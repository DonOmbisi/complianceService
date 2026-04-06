import cron from "node-cron";
import { complianceService } from "../services/complianceService";
import { logger } from "../utils/logger";

export function startEscalationJob(): void {
  cron.schedule("* * * * *", async () => {
    try {
      await complianceService.processPendingEscalations();
    } catch (error) {
      logger.error("Escalation job failed", error);
    }
  });

  logger.info("Escalation job scheduled to run every minute");
}
