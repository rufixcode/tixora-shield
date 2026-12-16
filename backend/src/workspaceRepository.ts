import { Prisma, type PrismaClient } from "@prisma/client";
import { prepareWorkspace, workspace, type WorkspaceData } from "./workspace";

export class WorkspaceConflict extends Error {}
export class InvalidWorkspaceChange extends Error {}

async function loadRecords(tx: Prisma.TransactionClient) {
  const [targets, assessments, observations, findings, activity] = await Promise.all([
    tx.target.findMany({ orderBy: { id: "asc" } }),
    tx.assessment.findMany({ orderBy: { id: "asc" } }),
    tx.observation.findMany({ orderBy: { id: "asc" } }),
    tx.finding.findMany({ orderBy: { id: "asc" } }),
    tx.auditEvent.findMany({ orderBy: { id: "desc" }, take: 10000 }),
  ]);
  return workspace.parse({
    targets: targets.map((item) => item.record),
    assessments: assessments.map((item) => item.record),
    observations: observations.map((item) => item.record),
    findings: findings.map((item) => item.record),
    activity: activity.map(({ date, actor, recordId, action }) => ({ date: date.toISOString(), actor, recordId, action })),
  });
}

export function getWorkspace(db: PrismaClient) {
  return db.$transaction(async (tx) => {
    const revision = (await tx.workspace.findUnique({ where: { id: 1 } }))?.revision ?? 0;
    return { revision, records: await loadRecords(tx) };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

export async function updateWorkspace(
  db: PrismaClient, incoming: { revision: number; records: WorkspaceData; reportId?: string }, actor: string,
) {
  const revision = incoming.revision;
  try {
    await db.workspace.create({ data: { id: 1 } });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
  }
  return db.$transaction(async (tx) => {
    const changed = await tx.workspace.updateMany({
      where: { id: 1, revision }, data: { revision: { increment: 1 } },
    });
    if (changed.count === 0) throw new WorkspaceConflict("The shared workspace changed. Reload it before trying again.");

    const previous = await loadRecords(tx);
    let prepared;
    try {
      prepared = prepareWorkspace(incoming.records, previous, actor, incoming.reportId);
    } catch (error) {
      throw new InvalidWorkspaceChange(error instanceof Error ? error.message : "Invalid workspace change.");
    }
    const { records, changes } = prepared;
    const updates = <T extends { id: string }>(now: T[], old: T[]) => {
      const byId = new Map(old.map((item) => [item.id, JSON.stringify(item)]));
      return now.filter((item) => byId.get(item.id) !== JSON.stringify(item));
    };

    for (const target of updates(records.targets, previous.targets)) {
      const data = { record: target };
      await tx.target.upsert({ where: { id: target.id }, create: { id: target.id, ...data }, update: data });
    }
    for (const assessment of updates(records.assessments, previous.assessments)) {
      const data = { targetId: assessment.targetId, record: assessment };
      await tx.assessment.upsert({ where: { id: assessment.id }, create: { id: assessment.id, ...data }, update: data });
    }
    for (const observation of updates(records.observations, previous.observations)) {
      const data = { assessmentId: observation.assessmentId, record: observation };
      await tx.observation.upsert({ where: { id: observation.id }, create: { id: observation.id, ...data }, update: data });
    }
    for (const finding of updates(records.findings, previous.findings)) {
      const data = { assessmentId: finding.assessmentId, record: finding };
      await tx.finding.upsert({ where: { id: finding.id }, create: { id: finding.id, ...data }, update: data });
    }

    if (changes.length) {
      await tx.auditEvent.createMany({ data: changes.map((item) => ({
        date: new Date(item.date), actor, action: item.action, recordId: item.recordId ?? "",
      })) });
    }
    return { revision: revision + 1, records };
  }, { timeout: 30_000 });
}
