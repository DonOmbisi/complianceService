import { Router } from "express";
import {
  getComplianceStatus,
  getMetricsController,
  triggerComplianceCheck,
} from "../controllers/complianceController";

export const complianceRouter = Router();

complianceRouter.get("/status", getComplianceStatus);
complianceRouter.post("/check", triggerComplianceCheck);
complianceRouter.get("/metrics", getMetricsController);
