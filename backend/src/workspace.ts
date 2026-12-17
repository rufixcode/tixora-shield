import { z } from "zod";

const text = (length: number) => z.string().max(length);
const id = text(191).min(1);
const scope = z.enum(["Review required", "In scope", "Out of scope"]);
const status = z.enum(["Planned", "In progress", "Completed"]);
const severity = z.enum(["Critical", "High", "Medium", "Low", "Informational"]);
const verdict = z.enum(["Pending review", "Confirmed", "Rejected", "Needs further investigation"]);
const optionalText = (length: number) => text(length).optional();
const date = z.iso.datetime();
const url = text(2048).refine((value) => {
  try {
    const parsed = new URL(value);
    return ["http:", "https:"].includes(parsed.protocol) && !parsed.username && !parsed.password && !parsed.search && !parsed.hash;
  } catch {
    return false;
  }
});
const target = z.object({
  id, name: text(250).min(1), url, owner: text(250), environment: text(250),
  authorization: text(250), scope, inScope: optionalText(2000), outOfScope: optionalText(2000),
  approvedBy: optionalText(250), expiresOn: z.union([z.iso.date(), z.literal("")]).optional(),
});
const assessment = z.object({
  id, title: text(150).min(1), targetId: id, targetName: text(250), targetUrl: url,
  authorization: text(250), status, notes: text(2000), assessor: optionalText(150),
  categories: optionalText(400), startedOn: optionalText(10), completedOn: optionalText(10),
  scopeSnapshot: target.optional(),
  inboxHash:z.string().regex(/^[a-f0-9]{64}$/).optional(),inboxDate:date.optional(),
  aiReview:z.object({draft:text(3000).min(1),provider:text(200),created:date,inputs:text(6000)}).optional(),
});
const observation = z.object({
  id, assessmentId: id, asset: text(250).min(1), service: text(150), notes: text(2000),
  port: optionalText(5), protocol: optionalText(30), source: optionalText(50),
});
const rating = z.enum(["Low", "Medium", "High"]).optional();
const finding = z.object({
  id, assessmentId: id, title: text(150).min(1), severity, verdict,
  evidence: text(2500), review: text(2000), remediation: text(2500),
  resolution: z.enum(["Open","In progress","Ready for retest","Verified fixed"]).optional(),
  assignedTo: optionalText(150), due: z.union([z.iso.date(),z.literal("")]).optional(),
  likelihood: rating, impact: rating, owasp: optionalText(100), retest: optionalText(1000),
  explanation: optionalText(3000),
  affectedComponent: optionalText(250), category: optionalText(100), aiDraft: optionalText(3000),
  attachment: z.object({ name: text(250), content: text(10000) }).optional(),
});
export const workspace = z.object({
  targets: z.array(target).max(1000),
  assessments: z.array(assessment).max(1000),
  observations: z.array(observation).max(5000),
  findings: z.array(finding).max(5000),
  activity: z.array(z.object({ date, action: text(300), actor: optionalText(191), recordId: id.optional() })).max(10000),
});

export type WorkspaceData = z.infer<typeof workspace>;

export function prepareWorkspace(next: WorkspaceData, previous: WorkspaceData, actor: string, reportId?: string) {
  const targets = new Map(next.targets.map((item) => [item.id, item]));
  const previousAssessments = new Map(previous.assessments.map((item) => [item.id, item]));
  const assessmentIds = new Set(next.assessments.map((item) => item.id));
  const unique = (items: { id: string }[]) => new Set(items.map((item) => item.id)).size === items.length;
  if (![next.targets, next.assessments, next.observations, next.findings].every(unique)) throw new Error("Duplicate record IDs.");
  if (new Set(next.targets.map((item) => new URL(item.url).href)).size !== next.targets.length) throw new Error("Duplicate target URL.");
  if (next.targets.some((item) => item.scope === "In scope" && !item.authorization.trim())) throw new Error("In-scope targets require an authorization reference.");

  const assessments = next.assessments.map((item) => {
    const prior = previousAssessments.get(item.id);
    if (prior) return {
      ...item, targetId: prior.targetId, targetName: prior.targetName, targetUrl: prior.targetUrl,
      authorization: prior.authorization, scopeSnapshot: prior.scopeSnapshot,
    };

    const approved = targets.get(item.targetId);
    const today = new Date().toISOString().slice(0, 10);
    if (!approved || approved.scope !== "In scope" || !approved.authorization.trim() ||
      (approved.expiresOn && approved.expiresOn < today)) {
      throw new Error("New assessments require a currently in-scope target with a valid authorization reference.");
    }
    return { ...item, targetName: approved.name, targetUrl: approved.url, authorization: approved.authorization, scopeSnapshot: approved };
  });
  if ([...next.observations, ...next.findings].some((item) => !assessmentIds.has(item.assessmentId))) {
    throw new Error("Every observation and finding must reference a saved assessment.");
  }
  if (next.findings.some((item) => item.verdict === "Rejected" && !item.review.trim())) throw new Error("Rejected findings require review notes.");

  const oldFindings = new Map(previous.findings.map(item => [item.id, item]));
  for (const item of next.findings) {
    const prior = oldFindings.get(item.id);
    if (item.resolution === "Verified fixed" && (item.verdict !== "Confirmed" || !item.retest?.trim())) {
      throw new Error("A verified fix requires a confirmed finding and retest notes.");
    }
    if (prior && prior.assessmentId !== item.assessmentId) throw new Error("Findings cannot move between assessments.");
    if (prior && prior.severity !== item.severity && !item.review.trim()) throw new Error("Explain severity changes.");
    if (item.verdict === "Confirmed" && (!prior || prior.verdict !== "Confirmed" || item.evidence !== prior.evidence || item.review !== prior.review)) {
      if (!item.review.trim() || !item.evidence.trim() || item.evidence.includes("Review the original report for evidence.")) {
        throw new Error("Confirmation requires evidence and a review note.");
      }
    }
  }
  const changes: WorkspaceData["activity"] = [];
  const date = new Date().toISOString();
  for (const [label, old, current] of [
    ["Target", previous.targets, next.targets], ["Assessment", previous.assessments, assessments],
    ["Observation", previous.observations, next.observations], ["Finding", previous.findings, next.findings],
  ] as const) {
    const before = new Map(old.map((item) => [item.id, item]));
    for (const item of current) {
      const prior = before.get(item.id);
      if (!prior || JSON.stringify(prior) !== JSON.stringify(item)) {
        const statusChange = prior && "status" in prior && "status" in item && prior.status !== item.status;
        const action = statusChange ? `Assessment status: ${prior.status} to ${item.status}` : `${label} ${prior ? "updated" : "created"}`;
        changes.push({ date, actor, recordId: item.id, action });
      }
      before.delete(item.id);
    }
    if (before.size) throw new Error("Existing shared records cannot be removed through this workflow.");
  }
  if (reportId) {
    if (!assessmentIds.has(reportId)) throw new Error("Unknown report assessment.");
    changes.push({ date, actor, recordId: reportId, action: "Assessment report requested" });
  }
  return { records: { ...next, assessments, activity: [...changes, ...previous.activity].slice(0, 10000) }, changes };
}
