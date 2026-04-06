import express, { NextFunction, Request, Response } from "express";
import { slackRouter } from "./routes/slackRoutes";
import { complianceRouter } from "./routes/complianceRoutes";
import { getMetricsController } from "./controllers/complianceController";
import { logger } from "./utils/logger";

export function createApp() {
  const app = express();

  app.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.use("/slack/events", express.raw({ type: "application/json" }));
  app.use(express.json());

  app.use("/slack", slackRouter);
  app.use("/compliance", complianceRouter);
  app.get("/metrics", getMetricsController);

  app.use((error: Error, _req: Request, res: Response, _next: NextFunction) => {
    logger.error("Unhandled application error", error);
    res.status(500).json({ error: error.message || "Internal server error" });
  });

  return app;
}
