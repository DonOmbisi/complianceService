import { createApp } from "./app";
import { config } from "./config";
import { initDb } from "./db";
import { startEscalationJob } from "./jobs/escalationJob";
import { complianceService } from "./services/complianceService";
import { logger } from "./utils/logger";

async function bootstrap() {
  await initDb();
  await complianceService.recoverPendingEscalations();
  startEscalationJob();

  const app = createApp();
  app.listen(config.PORT, () => {
    logger.info(`Compliance system listening on port ${config.PORT}`);
  });
}

bootstrap().catch((error) => {
  logger.error("Failed to start server", error);
  process.exit(1);
});
