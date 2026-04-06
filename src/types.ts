export interface SlackDepartureDetails {
  technicianName: string;
  propertyId: string;
  messageText: string;
  slackUserId?: string;
  channelId?: string;
  eventTs?: string;
}

export interface SheetUnitRecord {
  propertyId: string;
  technicianName: string;
  unit: string;
  notes: string;
}

export interface MissingNotesResult {
  propertyId: string;
  technicianName: string;
  unitsServiced: number;
  missingUnits: string[];
}

export interface TechnicianRecord {
  id: number;
  name: string;
  slackId: string | null;
}

export interface ComplianceLogRecord {
  id: number;
  technicianId: number;
  propertyId: string;
  missingNotesCount: number;
  status: string;
  createdAt: string;
  updatedAt: string;
  escalatedAt: string | null;
  escalationDueAt: string | null;
}

export interface PendingIssueRecord {
  complianceLogId: number;
  technicianId: number;
  technicianName: string;
  slackUserId: string | null;
  propertyId: string;
  dueAt: string;
}
