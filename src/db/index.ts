import { Pool } from "pg";
import { config } from "../config";
import { logger } from "../utils/logger";

export const pool = new Pool({
  connectionString: config.DATABASE_URL,
});

export async function initDb(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS technicians (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      slack_id TEXT UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS compliance_logs (
      id SERIAL PRIMARY KEY,
      technician_id INTEGER NOT NULL REFERENCES technicians(id),
      property_id TEXT NOT NULL,
      missing_notes_count INTEGER NOT NULL,
      status TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      escalated_at TIMESTAMPTZ
    );
  `);

  await pool.query(`
    ALTER TABLE compliance_logs
    ADD COLUMN IF NOT EXISTS escalation_due_at TIMESTAMPTZ;
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_compliance_logs_status_created_at
    ON compliance_logs (status, created_at DESC);
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_compliance_logs_pending_escalation
    ON compliance_logs (status, escalation_due_at)
    WHERE status = 'unresolved' AND escalated_at IS NULL;
  `);

  logger.info("Database schema ready");
}
