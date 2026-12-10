import "server-only";

import { AgentEngine, AgentTaskKind, AgentTaskStatus, Prisma } from "@/generated/prisma/client";
import { isJobSchemaMissing, JobSearchUnavailableError } from "@/data/jobs";
import { getPrisma } from "@/lib/prisma";

// Tasks the owner hands to Claude Code or Codex on their own computer. Admin pages
// call these after requireAdmin; the MCP endpoint after checking a personal token.

export const agentTaskKinds = ["evaluate_opportunity", "prepare_application"] as const;
export const agentEngines = ["claude", "codex"] as const;
export const agentTaskStatuses = ["pending", "running", "done", "failed", "cancelled"] as const;
export type AgentTaskKindName = (typeof agentTaskKinds)[number];
export type AgentEngineName = (typeof agentEngines)[number];
export type AgentTaskStatusName = (typeof agentTaskStatuses)[number];

export type AgentProgress = { at: string; text: string };
export type AgentTaskData = {
  id: string;
  kind: AgentTaskKindName;
  engine: AgentEngineName;
  status: AgentTaskStatusName;
  opportunityId: string | null;
  applicationId: string | null;
  company: string | null;
  title: string | null;
  instructions: string | null;
  progress: AgentProgress[];
  summary: string | null;
  error: string | null;
  runner: string | null;
  createdAt: string;
  claimedAt: string | null;
  finishedAt: string | null;
};
export type AgentRunnerData = { name: string; engines: AgentEngineName[]; version: string | null; lastSeenAt: string; online: boolean };

// A runner polls about every 20 seconds and a working agent reports at least every
// few minutes, so these windows tell "connected" and "interrupted" apart.
export const runnerOnlineMs = 2 * 60_000;
export const staleTaskMs = 20 * 60_000;
const maxProgress = 40;

const lower = <T extends string>(value: string) => value.toLowerCase() as T;
const active = [AgentTaskStatus.PENDING, AgentTaskStatus.RUNNING];

async function guard<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (isJobSchemaMissing(error)) throw new JobSearchUnavailableError();
    throw error;
  }
}

const include = {
  opportunity: { select: { company: true, title: true } },
  application: { select: { company: true, role: true } },
} satisfies Prisma.AgentTaskInclude;
type Row = Prisma.AgentTaskGetPayload<{ include: typeof include }>;

function progressOf(value: Prisma.JsonValue): AgentProgress[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => (item && typeof item === "object" && !Array.isArray(item) && typeof item.at === "string" && typeof item.text === "string" ? [{ at: item.at, text: item.text }] : []));
}

function isStale(row: { status: AgentTaskStatus; heartbeatAt: Date | null }, now = Date.now()) {
  return row.status === AgentTaskStatus.RUNNING && (!row.heartbeatAt || now - row.heartbeatAt.getTime() > staleTaskMs);
}

// Reads never write (Preview shares the database), so a running task whose agent
// stopped reporting is shown as interrupted here and closed on the next claim.
function toData(row: Row): AgentTaskData {
  const stale = isStale(row);
  return {
    id: row.id,
    kind: lower(row.kind),
    engine: lower(row.engine),
    status: stale ? "failed" : lower(row.status),
    opportunityId: row.opportunityId,
    applicationId: row.applicationId,
    company: row.application?.company ?? row.opportunity?.company ?? null,
    title: row.application?.role ?? row.opportunity?.title ?? null,
    instructions: row.instructions,
    progress: progressOf(row.progress),
    summary: row.summary,
    error: stale ? "interrupted" : row.error,
    runner: row.runner,
    createdAt: row.createdAt.toISOString(),
    claimedAt: row.claimedAt?.toISOString() ?? null,
    finishedAt: row.finishedAt?.toISOString() ?? null,
  };
}

// ---------------------------------------------------------------------------
// Admin panel

export async function listAgentTasks(limit = 50): Promise<AgentTaskData[]> {
  return guard(async () => {
    const rows = await getPrisma().agentTask.findMany({ include, orderBy: { createdAt: "desc" }, take: limit });
    return rows.map(toData);
  });
}

export async function agentTasksFor(target: { opportunityId?: string; applicationId?: string }): Promise<AgentTaskData[]> {
  return guard(async () => {
    const or = [
      ...(target.opportunityId ? [{ opportunityId: target.opportunityId }] : []),
      ...(target.applicationId ? [{ applicationId: target.applicationId }] : []),
    ];
    if (!or.length) return [];
    const rows = await getPrisma().agentTask.findMany({ where: { OR: or }, include, orderBy: { createdAt: "desc" }, take: 5 });
    return rows.map(toData);
  });
}

export async function countActiveAgentTasks(): Promise<number> {
  try {
    return await getPrisma().agentTask.count({
      where: { OR: [{ status: AgentTaskStatus.PENDING }, { status: AgentTaskStatus.RUNNING, heartbeatAt: { gte: new Date(Date.now() - staleTaskMs) } }] },
    });
  } catch (error) {
    if (isJobSchemaMissing(error)) return 0;
    throw error;
  }
}

export class AgentTargetNotFoundError extends Error {}

// Queues a task, or returns the one already waiting or running for the same work.
export async function queueAgentTask(input: { kind: AgentTaskKindName; engine: AgentEngineName; opportunityId?: string | null; applicationId?: string | null; instructions?: string | null }) {
  return guard(async () => {
    const prisma = getPrisma();
    const kind = input.kind.toUpperCase() as AgentTaskKind;
    let opportunityId = input.opportunityId ?? null;
    let applicationId = input.applicationId ?? null;
    if (applicationId) {
      const application = await prisma.jobApplication.findUnique({ where: { id: applicationId }, select: { opportunityId: true } });
      if (!application) throw new AgentTargetNotFoundError();
      opportunityId ??= application.opportunityId;
    } else if (opportunityId) {
      const opportunity = await prisma.jobOpportunity.findUnique({ where: { id: opportunityId }, select: { application: { select: { id: true } } } });
      if (!opportunity) throw new AgentTargetNotFoundError();
      if (kind === AgentTaskKind.PREPARE_APPLICATION) applicationId = opportunity.application?.id ?? null;
    } else {
      throw new AgentTargetNotFoundError();
    }
    const existing = await prisma.agentTask.findFirst({
      where: { kind, status: { in: active }, ...(applicationId ? { applicationId } : { opportunityId }) },
      include,
      orderBy: { createdAt: "desc" },
    });
    if (existing && !isStale(existing)) return { task: toData(existing), created: false };
    const row = await prisma.agentTask.create({
      data: { kind, engine: input.engine.toUpperCase() as AgentEngine, opportunityId, applicationId, instructions: input.instructions?.trim() || null },
      include,
    });
    return { task: toData(row), created: true };
  });
}

export async function cancelAgentTask(id: string) {
  return guard(async () => {
    const { count } = await getPrisma().agentTask.updateMany({
      where: { id, status: { in: active } },
      data: { status: AgentTaskStatus.CANCELLED, finishedAt: new Date() },
    });
    return count === 1;
  });
}

export async function retryAgentTask(id: string, engine?: AgentEngineName) {
  return guard(async () => {
    const prisma = getPrisma();
    const row = await prisma.agentTask.findUnique({ where: { id } });
    if (!row || !(row.status === AgentTaskStatus.FAILED || row.status === AgentTaskStatus.CANCELLED || isStale(row))) return null;
    if (isStale(row)) {
      await prisma.agentTask.updateMany({ where: { id, status: AgentTaskStatus.RUNNING }, data: { status: AgentTaskStatus.FAILED, error: "interrupted", finishedAt: new Date() } });
    }
    const queued = await queueAgentTask({
      kind: lower(row.kind),
      engine: engine ?? lower(row.engine),
      opportunityId: row.opportunityId,
      applicationId: row.applicationId,
      instructions: row.instructions,
    });
    // The new attempt replaces the one that did not finish.
    await prisma.agentTask.deleteMany({ where: { id, status: { in: [AgentTaskStatus.FAILED, AgentTaskStatus.CANCELLED] } } });
    return queued;
  });
}

export async function deleteAgentTask(id: string) {
  return guard(async () => {
    const prisma = getPrisma();
    const row = await prisma.agentTask.findUnique({ where: { id }, select: { status: true, heartbeatAt: true } });
    if (!row || (row.status === AgentTaskStatus.RUNNING && !isStale(row))) return false;
    await prisma.agentTask.delete({ where: { id } });
    return true;
  });
}

export async function listAgentRunners(): Promise<AgentRunnerData[]> {
  try {
    const rows = await getPrisma().agentRunner.findMany({ orderBy: { lastSeenAt: "desc" }, take: 5 });
    const now = Date.now();
    return rows.map((row) => ({
      name: row.name,
      engines: row.engines.filter((engine): engine is AgentEngineName => (agentEngines as readonly string[]).includes(engine)),
      version: row.version,
      lastSeenAt: row.lastSeenAt.toISOString(),
      online: now - row.lastSeenAt.getTime() < runnerOnlineMs,
    }));
  } catch (error) {
    if (isJobSchemaMissing(error)) return [];
    throw error;
  }
}

// A running task whose agent stopped reporting (computer asleep, runner closed).
async function expireStaleTasks() {
  await getPrisma().agentTask.updateMany({
    where: { status: AgentTaskStatus.RUNNING, heartbeatAt: { lt: new Date(Date.now() - staleTaskMs) } },
    data: { status: AgentTaskStatus.FAILED, error: "interrupted", finishedAt: new Date() },
  });
}

// ---------------------------------------------------------------------------
// Runner and agent (MCP)

export async function recordRunner(name: string, engines: AgentEngineName[], version: string | null) {
  const prisma = getPrisma();
  const current = await prisma.agentRunner.findUnique({ where: { name } });
  const same = current && current.version === version && current.engines.join() === engines.join();
  // One write a minute is enough to show the computer as connected.
  if (same && Date.now() - current.lastSeenAt.getTime() < 60_000) return;
  await prisma.agentRunner.upsert({
    where: { name },
    create: { name, engines, version, lastSeenAt: new Date() },
    update: { engines, version, lastSeenAt: new Date() },
  });
}

export async function claimNextAgentTask(runner: string, engines: AgentEngineName[]): Promise<AgentTaskData | null> {
  return guard(async () => {
    const prisma = getPrisma();
    await expireStaleTasks();
    const wanted = engines.map((engine) => engine.toUpperCase() as AgentEngine);
    // Another runner may claim the same row first; the conditional update decides.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const next = await prisma.agentTask.findFirst({ where: { status: AgentTaskStatus.PENDING, engine: { in: wanted } }, orderBy: { createdAt: "asc" }, select: { id: true } });
      if (!next) return null;
      const now = new Date();
      const { count } = await prisma.agentTask.updateMany({
        where: { id: next.id, status: AgentTaskStatus.PENDING },
        data: { status: AgentTaskStatus.RUNNING, runner, claimedAt: now, heartbeatAt: now, error: null },
      });
      if (count === 1) {
        const row = await prisma.agentTask.findUniqueOrThrow({ where: { id: next.id }, include });
        return toData(row);
      }
    }
    return null;
  });
}

export async function getRunningAgentTask(id: string): Promise<AgentTaskData | null> {
  return guard(async () => {
    const row = await getPrisma().agentTask.findUnique({ where: { id }, include });
    return row && row.status === AgentTaskStatus.RUNNING ? toData(row) : null;
  });
}

export async function reportAgentProgress(id: string, text?: string | null) {
  return guard(async () => {
    const prisma = getPrisma();
    const row = await prisma.agentTask.findUnique({ where: { id }, select: { status: true, progress: true } });
    if (!row || row.status !== AgentTaskStatus.RUNNING) return false;
    const progress = text ? [...progressOf(row.progress), { at: new Date().toISOString(), text }].slice(-maxProgress) : undefined;
    const { count } = await prisma.agentTask.updateMany({
      where: { id, status: AgentTaskStatus.RUNNING },
      data: { heartbeatAt: new Date(), ...(progress ? { progress } : {}) },
    });
    return count === 1;
  });
}

export async function finishAgentTask(id: string, outcome: { status: "done"; summary: string } | { status: "failed"; error: string }) {
  return guard(async () => {
    const prisma = getPrisma();
    // An application created by the agent belongs to the task from now on.
    const row = await prisma.agentTask.findUnique({ where: { id }, select: { applicationId: true, opportunity: { select: { application: { select: { id: true } } } } } });
    const applicationId = row && !row.applicationId ? row.opportunity?.application?.id : undefined;
    const { count } = await prisma.agentTask.updateMany({
      where: { id, status: AgentTaskStatus.RUNNING },
      data: {
        ...(outcome.status === "done"
          ? { status: AgentTaskStatus.DONE, summary: outcome.summary }
          : { status: AgentTaskStatus.FAILED, error: outcome.error }),
        ...(applicationId ? { applicationId } : {}),
        finishedAt: new Date(),
        heartbeatAt: new Date(),
      },
    });
    return count === 1;
  });
}
