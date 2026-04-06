import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().min(1),
  SLACK_BOT_TOKEN: z.string().optional(),
  SLACK_SIGNING_SECRET: z.string().optional(),
  SLACK_OPS_CHANNEL: z.string().default("#ops-compliance"),
  GOOGLE_SERVICE_ACCOUNT_KEY: z.string().optional(),
  GOOGLE_SHEET_ID: z.string().optional(),
  GOOGLE_SHEET_RANGE: z.string().default("Sheet1!A1:E1000"),
  GOOGLE_PROPERTY_COLUMN: z.string().default("property_id"),
  GOOGLE_TECHNICIAN_COLUMN: z.string().default("technician_name"),
  GOOGLE_UNIT_COLUMN: z.string().default("unit"),
  GOOGLE_NOTES_COLUMN: z.string().default("notes"),
  COMPLIANCE_ESCALATION_MINUTES: z.coerce.number().default(10),
  USE_MOCK_SHEETS: z
    .string()
    .default("true")
    .transform((value) => value.toLowerCase() === "true"),
});

export const config = envSchema.parse(process.env);
