import { Request, Response } from "express";
import { z } from "zod";
import { complianceService } from "../services/complianceService";

const manualCheckSchema = z.object({
  technicianName: z.string().min(1),
  propertyId: z.string().min(1),
  slackUserId: z.string().optional(),
});

export async function getComplianceStatus(_req: Request, res: Response): Promise<void> {
  const status = await complianceService.getStatus();
  res.json(status);
}

export async function triggerComplianceCheck(req: Request, res: Response): Promise<void> {
  const input = manualCheckSchema.parse(req.body);
  const result = await complianceService.manualCheck(input);
  res.status(202).json(result);
}

export async function getMetricsController(_req: Request, res: Response): Promise<void> {
  const metrics = await complianceService.getMetrics();
  res.json(metrics);
}
