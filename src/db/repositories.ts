import { pool } from "./index";
import { ComplianceLogRecord, PendingIssueRecord, TechnicianRecord } from "../types";

function mapTechnician(row: any): TechnicianRecord {
  return {
    id: row.id,
    name: row.name,
    slackId: row.slack_id,
  };
}

function mapComplianceLog(row: any): ComplianceLogRecord {
  return {
    id: row.id,
    technicianId: row.technician_id,
    propertyId: row.property_id,
    missingNotesCount: row.missing_notes_count,
    status: row.status,
    createdAt: row.created_at?.toISOString?.() ?? row.created_at,
    updatedAt: row.updated_at?.toISOString?.() ?? row.updated_at,
    escalatedAt: row.escalated_at?.toISOString?.() ?? row.escalated_at ?? null,
    escalationDueAt: row.escalation_due_at?.toISOString?.() ?? row.escalation_due_at ?? null,
  };
}

export async function upsertTechnician(name: string, slackId?: string): Promise<TechnicianRecord> {
  if (slackId) {
    const result = await pool.query(
      `
        INSERT INTO technicians (name, slack_id)
        VALUES ($1, $2)
        ON CONFLICT (slack_id)
        DO UPDATE SET name = EXCLUDED.name
        RETURNING *;
      `,
      [name, slackId],
    );

    return mapTechnician(result.rows[0]);
  }

  const existing = await pool.query(`SELECT * FROM technicians WHERE LOWER(name) = LOWER($1) LIMIT 1`, [name]);
  if (existing.rowCount) {
    return mapTechnician(existing.rows[0]);
  }

  const inserted = await pool.query(`INSERT INTO technicians (name) VALUES ($1) RETURNING *`, [name]);
  return mapTechnician(inserted.rows[0]);
}

export async function createComplianceLog(
  technicianId: number,
  propertyId: string,
  missingNotesCount: number,
  status: string,
  escalationDueAt?: string | null,
): Promise<ComplianceLogRecord> {
  const result = await pool.query(
    `
      INSERT INTO compliance_logs (technician_id, property_id, missing_notes_count, status, escalation_due_at)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *;
    `,
    [technicianId, propertyId, missingNotesCount, status, escalationDueAt ?? null],
  );

  return mapComplianceLog(result.rows[0]);
}

export async function markComplianceLogResolved(logId: number, missingNotesCount = 0): Promise<void> {
  await pool.query(
    `
      UPDATE compliance_logs
      SET status = 'resolved',
          missing_notes_count = $2,
          escalation_due_at = NULL,
          updated_at = NOW()
      WHERE id = $1;
    `,
    [logId, missingNotesCount],
  );
}

export async function markComplianceLogEscalated(logId: number, missingNotesCount: number): Promise<void> {
  await pool.query(
    `
      UPDATE compliance_logs
      SET missing_notes_count = $2,
          escalated_at = COALESCE(escalated_at, NOW()),
          escalation_due_at = NULL,
          updated_at = NOW()
      WHERE id = $1;
    `,
    [logId, missingNotesCount],
  );
}

export async function getComplianceLogById(logId: number): Promise<ComplianceLogRecord | null> {
  const result = await pool.query(`SELECT * FROM compliance_logs WHERE id = $1`, [logId]);
  return result.rowCount ? mapComplianceLog(result.rows[0]) : null;
}

export async function listComplianceLogs(limit = 50): Promise<ComplianceLogRecord[]> {
  const result = await pool.query(
    `
      SELECT * FROM compliance_logs
      ORDER BY created_at DESC
      LIMIT $1;
    `,
    [limit],
  );

  return result.rows.map(mapComplianceLog);
}

export async function getMetrics(): Promise<{
  total_logs: number;
  unresolved_logs: number;
  resolved_logs: number;
  escalated_logs: number;
}> {
  const result = await pool.query(`
    SELECT
      COUNT(*)::int AS total_logs,
      COUNT(*) FILTER (WHERE status = 'unresolved')::int AS unresolved_logs,
      COUNT(*) FILTER (WHERE status = 'resolved')::int AS resolved_logs,
      COUNT(*) FILTER (WHERE escalated_at IS NOT NULL)::int AS escalated_logs
    FROM compliance_logs;
  `);

  return result.rows[0];
}

function mapPendingIssue(row: any): PendingIssueRecord {
  return {
    complianceLogId: row.compliance_log_id,
    technicianId: row.technician_id,
    technicianName: row.technician_name,
    slackUserId: row.slack_user_id,
    propertyId: row.property_id,
    dueAt: row.due_at?.toISOString?.() ?? row.due_at,
  };
}

export async function listPendingEscalations(): Promise<PendingIssueRecord[]> {
  const result = await pool.query(
    `
      SELECT
        cl.id AS compliance_log_id,
        cl.technician_id,
        t.name AS technician_name,
        t.slack_id AS slack_user_id,
        cl.property_id,
        cl.escalation_due_at AS due_at
      FROM compliance_logs cl
      INNER JOIN technicians t ON t.id = cl.technician_id
      WHERE cl.status = 'unresolved'
        AND cl.escalated_at IS NULL
        AND cl.escalation_due_at IS NOT NULL
      ORDER BY cl.escalation_due_at ASC;
    `,
  );

  return result.rows.map(mapPendingIssue);
}

export async function listDueEscalations(nowIso: string): Promise<PendingIssueRecord[]> {
  const result = await pool.query(
    `
      SELECT
        cl.id AS compliance_log_id,
        cl.technician_id,
        t.name AS technician_name,
        t.slack_id AS slack_user_id,
        cl.property_id,
        cl.escalation_due_at AS due_at
      FROM compliance_logs cl
      INNER JOIN technicians t ON t.id = cl.technician_id
      WHERE cl.status = 'unresolved'
        AND cl.escalated_at IS NULL
        AND cl.escalation_due_at IS NOT NULL
        AND cl.escalation_due_at <= $1::timestamptz
      ORDER BY cl.escalation_due_at ASC;
    `,
    [nowIso],
  );

  return result.rows.map(mapPendingIssue);
}
