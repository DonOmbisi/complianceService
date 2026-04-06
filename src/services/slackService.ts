import crypto from "crypto";
import { WebClient } from "@slack/web-api";
import { config } from "../config";
import { logger } from "../utils/logger";

type SentMessage = {
  channel: string;
  text: string;
  simulated: boolean;
  sentAt: string;
};

class SlackService {
  private readonly client = config.SLACK_BOT_TOKEN ? new WebClient(config.SLACK_BOT_TOKEN) : null;
  private readonly sentMessages: SentMessage[] = [];

  verifySignature(rawBody: string, timestamp?: string, signature?: string): boolean {
    if (!config.SLACK_SIGNING_SECRET) {
      return true;
    }

    if (!timestamp || !signature) {
      return false;
    }

    const baseString = `v0:${timestamp}:${rawBody}`;
    const computed = `v0=${crypto
      .createHmac("sha256", config.SLACK_SIGNING_SECRET)
      .update(baseString)
      .digest("hex")}`;

    if (computed.length !== signature.length) {
      return false;
    }

    return crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(signature));
  }

  async sendDirectMessage(slackUserId: string | undefined, text: string): Promise<void> {
    if (!slackUserId) {
      logger.warn("Skipping DM because no Slack user ID was available", { text });
      return;
    }

    if (!this.client) {
      await this.sendMessage(slackUserId, text);
      return;
    }

    const openResult = await this.client.conversations.open({ users: slackUserId });
    const dmChannelId = openResult.channel?.id;
    if (!dmChannelId) {
      throw new Error(`Unable to open a DM conversation for Slack user ${slackUserId}`);
    }

    await this.sendMessage(dmChannelId, text);
  }

  async sendOpsEscalation(text: string): Promise<void> {
    await this.sendMessage(config.SLACK_OPS_CHANNEL, text);
  }

  getSentMessages(): SentMessage[] {
    return this.sentMessages;
  }

  private async sendMessage(channel: string, text: string): Promise<void> {
    if (this.client) {
      await this.client.chat.postMessage({ channel, text });
      logger.info("Slack message sent", { channel, text });
    } else {
      logger.warn("Slack token missing, simulating message", { channel, text });
    }

    this.sentMessages.unshift({
      channel,
      text,
      simulated: !this.client,
      sentAt: new Date().toISOString(),
    });
    this.sentMessages.splice(25);
  }
}

export const slackService = new SlackService();
