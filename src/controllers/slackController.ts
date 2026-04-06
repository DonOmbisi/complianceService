import { Request, Response } from "express";
import { complianceService } from "../services/complianceService";
import { slackService } from "../services/slackService";
import { logger } from "../utils/logger";

export async function handleSlackEvent(req: Request, res: Response): Promise<void> {
  const rawBody = req.body instanceof Buffer ? req.body.toString("utf8") : JSON.stringify(req.body ?? {});
  const signature = req.header("X-Slack-Signature");
  const timestamp = req.header("X-Slack-Request-Timestamp");

  if (!slackService.verifySignature(rawBody, timestamp, signature)) {
    res.status(401).json({ error: "Invalid Slack signature" });
    return;
  }

  const payload = req.body instanceof Buffer ? JSON.parse(rawBody) : req.body;

  if (payload.type === "url_verification") {
    res.status(200).json({ challenge: payload.challenge });
    return;
  }

  if (payload.type === "event_callback" && payload.event?.type === "message" && !payload.event?.bot_id) {
    try {
      const details = complianceService.extractDepartureDetails({
        text: payload.event.text ?? "",
        user: payload.event.user,
      });

      if (details) {
        details.channelId = payload.event.channel;
        details.eventTs = payload.event.ts;
        await complianceService.handleDeparture(details);
      }
    } catch (error) {
      logger.error("Failed to process Slack event", error);
      res.status(500).json({ error: "Failed to process Slack event" });
      return;
    }
  }

  res.status(200).json({ ok: true });
}
