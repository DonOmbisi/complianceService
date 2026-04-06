import { Router } from "express";
import { handleSlackEvent } from "../controllers/slackController";

export const slackRouter = Router();

slackRouter.post("/events", handleSlackEvent);
