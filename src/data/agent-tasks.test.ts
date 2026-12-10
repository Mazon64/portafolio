import { beforeEach, describe, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => ({
  db: {
    agentTask: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      findMany: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
      deleteMany: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    jobApplication: { findUnique: vi.fn() },
    jobOpportunity: { findUnique: vi.fn() },
    agentRunner: { findUnique: vi.fn(), upsert: vi.fn(), findMany: vi.fn() },
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => db }));
vi.mock("@/data/jobs", () => ({ isJobSchemaMissing: () => false, JobSearchUnavailableError: class extends Error {} }));

import { claimNextAgentTask, finishAgentTask, listAgentTasks, queueAgentTask, recordRunner, reportAgentProgress, retryAgentTask } from "./agent-tasks";

const taskId = "00000000-0000-4000-8000-0000000000aa";
const row = (overrides: Record<string, unknown> = {}) => ({
  id: taskId,
  kind: "EVALUATE_OPPORTUNITY",
  engine: "CLAUDE",
  status: "PENDING",
  opportunityId: "opp",
  applicationId: null,
  instructions: null,
  progress: [],
  summary: null,
  error: null,
  runner: null,
  claimedAt: null,
  heartbeatAt: null,
  finishedAt: null,
  createdAt: new Date("2026-12-10T10:00:00Z"),
  updatedAt: new Date("2026-12-10T10:00:00Z"),
  opportunity: { company: "Acme", title: "Frontend" },
  application: null,
  ...overrides,
});

describe("agent tasks", () => {
  beforeEach(() => {
    for (const model of Object.values(db)) for (const fn of Object.values(model)) fn.mockReset();
  });

  it("claims the oldest pending task and survives losing a race to another runner", async () => {
    db.agentTask.updateMany.mockResolvedValueOnce({ count: 0 }); // expire stale
    db.agentTask.findFirst.mockResolvedValueOnce({ id: "first" }).mockResolvedValueOnce({ id: taskId });
    db.agentTask.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    db.agentTask.findUniqueOrThrow.mockResolvedValue(row({ status: "RUNNING", heartbeatAt: new Date() }));

    const task = await claimNextAgentTask("pc", ["claude"]);

    expect(task).toMatchObject({ id: taskId, status: "running", company: "Acme" });
    expect(db.agentTask.findFirst).toHaveBeenLastCalledWith(expect.objectContaining({ where: { status: "PENDING", engine: { in: ["CLAUDE"] } } }));
    expect(db.agentTask.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: { id: taskId, status: "PENDING" } }));
  });

  it("returns nothing when no task waits for the runner's engines", async () => {
    db.agentTask.updateMany.mockResolvedValue({ count: 0 });
    db.agentTask.findFirst.mockResolvedValue(null);
    expect(await claimNextAgentTask("pc", ["codex"])).toBeNull();
  });

  it("shows a running task whose agent went quiet as interrupted without writing", async () => {
    db.agentTask.findMany.mockResolvedValue([row({ status: "RUNNING", heartbeatAt: new Date(Date.now() - 60 * 60_000) })]);
    const [task] = await listAgentTasks();
    expect(task).toMatchObject({ status: "failed", error: "interrupted" });
    expect(db.agentTask.updateMany).not.toHaveBeenCalled();
  });

  it("reuses a task already in progress for the same work", async () => {
    db.jobOpportunity.findUnique.mockResolvedValue({ application: null });
    db.agentTask.findFirst.mockResolvedValue(row({ status: "RUNNING", heartbeatAt: new Date() }));
    const result = await queueAgentTask({ kind: "evaluate_opportunity", engine: "claude", opportunityId: "opp" });
    expect(result.created).toBe(false);
    expect(db.agentTask.create).not.toHaveBeenCalled();
  });

  it("queues application work against the existing application", async () => {
    db.jobOpportunity.findUnique.mockResolvedValue({ application: { id: "app" } });
    db.agentTask.findFirst.mockResolvedValue(null);
    db.agentTask.create.mockResolvedValue(row({ kind: "PREPARE_APPLICATION", applicationId: "app" }));
    await queueAgentTask({ kind: "prepare_application", engine: "codex", opportunityId: "opp", instructions: "  " });
    expect(db.agentTask.create).toHaveBeenCalledWith(expect.objectContaining({ data: { kind: "PREPARE_APPLICATION", engine: "CODEX", opportunityId: "opp", applicationId: "app", instructions: null } }));
  });

  it("keeps the last progress entries and ignores tasks that are not running", async () => {
    const progress = Array.from({ length: 40 }, (_, index) => ({ at: "2026-12-10T10:00:00Z", text: `step ${index}` }));
    db.agentTask.findUnique.mockResolvedValueOnce({ status: "RUNNING", progress });
    db.agentTask.updateMany.mockResolvedValue({ count: 1 });
    expect(await reportAgentProgress(taskId, "latest")).toBe(true);
    const saved = db.agentTask.updateMany.mock.calls[0][0].data.progress;
    expect(saved).toHaveLength(40);
    expect(saved.at(-1).text).toBe("latest");
    expect(saved[0].text).toBe("step 1");

    db.agentTask.findUnique.mockResolvedValueOnce({ status: "DONE", progress: [] });
    expect(await reportAgentProgress(taskId, "late")).toBe(false);
  });

  it("links the application the agent created when the task finishes", async () => {
    db.agentTask.findUnique.mockResolvedValue({ applicationId: null, opportunity: { application: { id: "app" } } });
    db.agentTask.updateMany.mockResolvedValue({ count: 1 });
    expect(await finishAgentTask(taskId, { status: "done", summary: "Listo" })).toBe(true);
    expect(db.agentTask.updateMany).toHaveBeenCalledWith({
      where: { id: taskId, status: "RUNNING" },
      data: expect.objectContaining({ status: "DONE", summary: "Listo", applicationId: "app" }),
    });
  });

  it("retries only tasks that did not finish and replaces them", async () => {
    db.agentTask.findUnique.mockResolvedValueOnce(row({ status: "DONE" }));
    expect(await retryAgentTask(taskId)).toBeNull();

    db.agentTask.findUnique.mockResolvedValueOnce(row({ status: "FAILED" }));
    db.jobOpportunity.findUnique.mockResolvedValue({ application: null });
    db.agentTask.findFirst.mockResolvedValue(null);
    db.agentTask.create.mockResolvedValue(row({ id: "new" }));
    db.agentTask.deleteMany.mockResolvedValue({ count: 1 });
    const result = await retryAgentTask(taskId, "codex");
    expect(result?.task.id).toBe("new");
    expect(db.agentTask.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ engine: "CODEX" }) }));
    expect(db.agentTask.deleteMany).toHaveBeenCalledWith({ where: { id: taskId, status: { in: ["FAILED", "CANCELLED"] } } });
  });

  it("records the runner at most once a minute", async () => {
    db.agentRunner.findUnique.mockResolvedValue({ name: "pc", engines: ["claude"], version: "1", lastSeenAt: new Date() });
    await recordRunner("pc", ["claude"], "1");
    expect(db.agentRunner.upsert).not.toHaveBeenCalled();
    await recordRunner("pc", ["claude", "codex"], "1");
    expect(db.agentRunner.upsert).toHaveBeenCalledTimes(1);
  });
});
