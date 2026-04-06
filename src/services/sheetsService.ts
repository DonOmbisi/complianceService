import fs from "fs";
import path from "path";
import { google } from "googleapis";
import { config } from "../config";
import { logger } from "../utils/logger";
import { MissingNotesResult, SheetUnitRecord } from "../types";

function parseServiceAccountKey(raw: string): Record<string, string> {
  const trimmed = raw.trim();
  const candidatePaths = [path.resolve(trimmed)];

  const windowsPathMatch = trimmed.match(/^([A-Za-z]):\\(.*)$/);
  if (windowsPathMatch) {
    const driveLetter = windowsPathMatch[1].toLowerCase();
    const remainder = windowsPathMatch[2].replace(/\\/g, "/");
    candidatePaths.unshift(`/mnt/${driveLetter}/${remainder}`);
  }

  const existingPath = candidatePaths.find((candidate) => fs.existsSync(candidate));
  if (existingPath) {
    return JSON.parse(fs.readFileSync(existingPath, "utf8"));
  }

  if (trimmed.startsWith("{")) {
    return JSON.parse(trimmed);
  }

  throw new Error(
    "GOOGLE_SERVICE_ACCOUNT_KEY must be valid JSON or a readable path to a service-account JSON file.",
  );
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, "_");
}

class SheetsService {
  async getMissingNotes(propertyId: string, technicianName: string): Promise<MissingNotesResult> {
    const rows = config.USE_MOCK_SHEETS || !config.GOOGLE_SERVICE_ACCOUNT_KEY || !config.GOOGLE_SHEET_ID
      ? this.readMockRows()
      : await this.readGoogleSheetRows();

    const filtered = rows.filter(
      (row) =>
        row.propertyId.toLowerCase() === propertyId.toLowerCase() &&
        row.technicianName.toLowerCase() === technicianName.toLowerCase(),
    );

    const missingUnits = filtered.filter((row) => !row.notes.trim()).map((row) => row.unit);

    return {
      propertyId,
      technicianName,
      unitsServiced: filtered.length,
      missingUnits,
    };
  }

  private readMockRows(): SheetUnitRecord[] {
    const filePath = path.resolve(process.cwd(), "test-data", "sheetData.json");
    const payload = JSON.parse(fs.readFileSync(filePath, "utf8")) as { rows: SheetUnitRecord[] };
    return payload.rows;
  }

  private async readGoogleSheetRows(): Promise<SheetUnitRecord[]> {
    const auth = new google.auth.GoogleAuth({
      credentials: parseServiceAccountKey(config.GOOGLE_SERVICE_ACCOUNT_KEY!),
      scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
    });

    const sheets = google.sheets({ version: "v4", auth });
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: config.GOOGLE_SHEET_ID!,
      range: config.GOOGLE_SHEET_RANGE,
    });

    const values = response.data.values ?? [];
    const [headerRow, ...dataRows] = values;
    if (!headerRow) {
      logger.warn("Google Sheet returned no header row");
      return [];
    }

    const headerMap = headerRow.map((cell) => normalizeHeader(String(cell)));
    const propertyColumn = normalizeHeader(config.GOOGLE_PROPERTY_COLUMN);
    const technicianColumn = normalizeHeader(config.GOOGLE_TECHNICIAN_COLUMN);
    const unitColumn = normalizeHeader(config.GOOGLE_UNIT_COLUMN);
    const notesColumn = normalizeHeader(config.GOOGLE_NOTES_COLUMN);

    return dataRows.map((row) => {
      const record = Object.fromEntries(headerMap.map((key, index) => [key, String(row[index] ?? "")]));
      return {
        propertyId: record[propertyColumn] ?? "",
        technicianName: record[technicianColumn] ?? "",
        unit: record[unitColumn] ?? "",
        notes: record[notesColumn] ?? "",
      };
    });
  }
}

export const sheetsService = new SheetsService();
