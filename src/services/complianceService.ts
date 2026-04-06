import {
  createComplianceLog,
  getComplianceLogById,
  getMetrics,
  listDueEscalations,
  listComplianceLogs,
  listPendingEscalations,
  markComplianceLogEscalated,
  markComplianceLogResolved,
  upsertTechnician,
} from "../db/repositories";
import { config } from "../config";
import { SlackDepartureDetails } from "../types";
import { sheetsService } from "./sheetsService";
import { slackService } from "./slackService";
import { logger } from "../utils/logger";

const departureKeywords = ["leave", "leaving", "left", "done", "heading out", "departure"];

class ComplianceService {
  isDepartureMessage(text: string): boolean {
    const lowered = text.toLowerCase();
    return departureKeywords.some((keyword) => lowered.includes(keyword));
  }

  extractDepartureDetails(payload: { text: string; user?: string }): SlackDepartureDetails | null {
    const text = payload.text.trim();
    if (!this.isDepartureMessage(text)) {
      return null;
    }

    const propertyMatch = text.match(/(?:property|site|prop)[\s:#-]*([a-z0-9_-]+)/i);
    const technicianMatch = text.match(/(?:tech|technician|name)[\s:#-]*([a-z .'-]+)/i);

    const propertyId = propertyMatch?.[1] ?? "UNKNOWN_PROPERTY";
    const technicianName = technicianMatch?.[1]?.trim() ?? payload.user ?? "Unknown Technician";

    return {
      technicianName,
      propertyId,
      messageText: text,
      slackUserId: payload.user,
    };
  }

  async handleDeparture(details: SlackDepartureDetails): Promise<{
    missingNotesCount: number;
    complianceLogId: number;
    scheduledEscalation: boolean;
    notificationDelivered: boolean;
    notificationError?: string;
  }> {
    const technician = await upsertTechnician(details.technicianName, details.slackUserId);
    const result = await sheetsService.getMissingNotes(details.propertyId, technician.name);

    if (result.unitsServiced === 0) {
      logger.warn("No matching sheet rows found for departure event", details);
    }

    const status = result.missingUnits.length > 0 ? "unresolved" : "resolved";
    const escalationDueAt =
      result.missingUnits.length > 0
        ? new Date(Date.now() + config.COMPLIANCE_ESCALATION_MINUTES * 60_000).toISOString()
        : null;
    const log = await createComplianceLog(
      technician.id,
      details.propertyId,
      result.missingUnits.length,
      status,
      escalationDueAt,
    );
    let notificationDelivered = false;
    let notificationError: string | undefined;

    if (result.missingUnits.length > 0) {
      const unitsLabel = result.missingUnits.join(", ");
      try {
        await slackService.sendDirectMessage(
          details.slackUserId,
          `You have missing notes for ${result.missingUnits.length} units (${unitsLabel}) at property ${details.propertyId}. Please complete before leaving.`,
        );
        notificationDelivered = true;
      } catch (error) {
        notificationError = error instanceof Error ? error.message : "Slack DM failed";
        logger.error("Failed to send compliance DM", {
          error: notificationError,
          technicianName: technician.name,
          propertyId: details.propertyId,
          complianceLogId: log.id,
        });
      }
    }

    return {
      missingNotesCount: result.missingUnits.length,
      complianceLogId: log.id,
      scheduledEscalation: result.missingUnits.length > 0,
      notificationDelivered,
      ...(notificationError ? { notificationError } : {}),
    };
  }

  async manualCheck(input: { technicianName: string; propertyId: string; slackUserId?: string }) {
    return this.handleDeparture({
      technicianName: input.technicianName,
      propertyId: input.propertyId,
      messageText: "manual compliance check",
      slackUserId: input.slackUserId,
    });
  }

  async recoverPendingEscalations(): Promise<void> {
    const pendingEscalations = await listPendingEscalations();
    logger.info(`Recovered ${pendingEscalations.length} pending escalations from Postgres`);
  }

  async processPendingEscalations(): Promise<void> {
    const dueIssues = await listDueEscalations(new Date().toISOString());

    for (const issue of dueIssues) {
      const currentLog = await getComplianceLogById(issue.complianceLogId);
      if (!currentLog || currentLog.status === "resolved") {
        continue;
      }

      const result = await sheetsService.getMissingNotes(issue.propertyId, issue.technicianName);
      if (result.missingUnits.length === 0) {
        await markComplianceLogResolved(issue.complianceLogId, 0);
        logger.info("Compliance issue resolved before escalation", issue);
        continue;
      }

      try {
        await slackService.sendOpsEscalation(
          `Tech ${issue.technicianName} left property ${issue.propertyId} with ${result.missingUnits.length} missing notes.`,
        );
      } catch (error) {
        logger.error("Failed to send ops escalation", {
          error: error instanceof Error ? error.message : "Slack escalation failed",
          technicianName: issue.technicianName,
          propertyId: issue.propertyId,
          complianceLogId: issue.complianceLogId,
        });
      }

      await markComplianceLogEscalated(issue.complianceLogId, result.missingUnits.length);
    }
  }

  async getStatus() {
    const logs = await listComplianceLogs();
    const pendingEscalations = await listPendingEscalations();
    return {
      logs,
      pendingEscalations,
      recentSlackMessages: slackService.getSentMessages(),
    };
  }

  async getMetrics() {
    const metrics = await getMetrics();
    const pendingEscalations = await listPendingEscalations();
    return {
      totalLogs: metrics.total_logs,
      unresolvedLogs: metrics.unresolved_logs,
      resolvedLogs: metrics.resolved_logs,
      escalatedLogs: metrics.escalated_logs,
      pendingEscalations: pendingEscalations.length,
    };
  }
}

export const complianceService = new ComplianceService();
