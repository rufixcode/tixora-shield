import { readRecords, reviewKey, writeRecords } from './workspaceClient';
export const severities = ["Critical", "High", "Medium", "Low", "Informational"] as const;
export const verdicts = ["Pending review", "Confirmed", "Rejected", "Needs further investigation"] as const;

export type Observation = { id: string; assessmentId: string; asset: string; service: string; notes: string; port?: string; protocol?: string; source?: string };
export type Finding = {
  id: string;
  assessmentId: string;
  title: string;
  severity: (typeof severities)[number];
  verdict: (typeof verdicts)[number];
  evidence: string;
  review: string;
  remediation: string;
  affectedComponent?: string;
  category?: string;
  likelihood?: string;
  impact?: string;
  owasp?: string;
  resolution?: string;
  assignedTo?: string;
  due?: string;
  retest?: string;
  explanation?: string;
  aiDraft?: string;
  attachment?: { name: string; content: string };
};
export function riskScore(item: Finding) {
  const ratings=["Low","Medium","High"];
  const score=(ratings.indexOf(item.likelihood || "")+1)*(ratings.indexOf(item.impact || "")+1);
  return score || undefined;
}
type Activity = { date: string; action: string; actor?: string; recordId?: string };
export type ReviewData = { observations: Observation[]; findings: Finding[]; activity: Activity[] };

const empty: ReviewData = { observations: [], findings: [], activity: [] };

export function readReview(browserOnly = false): ReviewData {
  const raw = readRecords(reviewKey, browserOnly);
  if (raw === null) return empty;
  const data = JSON.parse(raw);
  if (!Array.isArray(data?.observations) || !Array.isArray(data?.findings) || !Array.isArray(data?.activity)) {
    throw new Error("Invalid review records");
  }
  return data;
}

export async function saveReview(update: (data: ReviewData) => Partial<ReviewData>, action: string) {
  const current = readReview();
  const next = {
    ...current,
    ...update(current),
    activity: [{ date: new Date().toISOString(), action }, ...current.activity],
  };
  await writeRecords(reviewKey, JSON.stringify(next));
}

export function recentReview() {
  try {
    return { data: readReview(), error: "" };
  } catch {
    return { data: empty, error: "Saved review records could not be read from this browser." };
  }
}
