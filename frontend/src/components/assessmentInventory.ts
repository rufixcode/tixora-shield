import type { Target } from './targetInventory';
import { readRecords, assessmentKey } from './workspaceClient';
export const storageKey = assessmentKey;
export const statuses = ["Planned", "In progress", "Completed"] as const;

export type Status = (typeof statuses)[number];
export type Assessment = {
  id: string;
  title: string;
  targetId: string;
  targetName: string;
  targetUrl: string;
  authorization: string;
  status: Status;
  notes: string;
  assessor?: string;
  categories?: string;
  startedOn?: string;
  completedOn?: string;
  scopeSnapshot?: Target;
  inboxHash?:string; inboxDate?:string;
  aiReview?: {draft:string;provider:string;created:string;inputs:string};
};

export function loadAssessments(browserOnly = false): { records: Assessment[]; error: string } {
  try {
    const saved = readRecords(storageKey, browserOnly);
    const records: unknown = saved === null ? [] : JSON.parse(saved);
    if (!Array.isArray(records) || !records.every((record) =>
      record && statuses.includes(record.status) &&
      ["id", "title", "targetId", "targetName", "targetUrl", "authorization", "notes"]
        .every((field) => typeof record[field] === "string")
    )) {
      throw new Error("Invalid assessment records");
    }
    return { records, error: "" };
  } catch {
    return { records: [], error: "Saved assessments could not be read from this browser." };
  }
}

