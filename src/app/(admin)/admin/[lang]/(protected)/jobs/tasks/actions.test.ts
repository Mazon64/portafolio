import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { requireAdminMock, queueMock } = vi.hoisted(() => ({ requireAdminMock: vi.fn(), queueMock: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/authorization", () => ({ requireAdmin: requireAdminMock }));
vi.mock("@/data/jobs", () => ({ JobSearchUnavailableError: class extends Error {} }));
vi.mock("@/data/agent-tasks", () => ({
  AgentTargetNotFoundError: class extends Error {},
  agentEngines: ["claude", "codex"],
  agentTaskKinds: ["evaluate_opportunity", "prepare_application"],
  queueAgentTask: queueMock,
  cancelAgentTask: vi.fn(),
  deleteAgentTask: vi.fn(),
  retryAgentTask: vi.fn(),
}));

import { queueAgentTaskAction } from "./actions";

const opportunityId = "00000000-0000-4000-8000-0000000000bb";
function form(values: Record<string, string> = {}) {
  const data = new FormData();
  for (const [key, value] of Object.entries({ lang: "es", kind: "evaluate_opportunity", engine: "claude", opportunityId, applicationId: "", instructions: "", ...values })) data.set(key, value);
  return data;
}

describe("queueAgentTaskAction", () => {
  beforeEach(() => {
    vi.stubEnv("CMS_WRITES_ENABLED", "true");
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("JOB_SEARCH_ENABLED", "true");
    vi.stubEnv("MCP_ENABLED", "true");
    requireAdminMock.mockReset().mockResolvedValue(undefined);
    queueMock.mockReset().mockResolvedValue({ task: { id: "t1" }, created: true });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("queues the task for the chosen engine", async () => {
    expect(await queueAgentTaskAction({ status: "idle" }, form({ instructions: "Destaca pagos" }))).toEqual({ status: "queued", taskId: "t1" });
    expect(queueMock).toHaveBeenCalledWith({ kind: "evaluate_opportunity", engine: "claude", opportunityId, applicationId: null, instructions: "Destaca pagos" });
  });

  it("refuses visitors, Preview and an unknown engine", async () => {
    requireAdminMock.mockRejectedValueOnce(new Error("no"));
    expect((await queueAgentTaskAction({ status: "idle" }, form())).status).toBe("disabled");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect((await queueAgentTaskAction({ status: "idle" }, form())).status).toBe("disabled");
    vi.stubEnv("VERCEL_ENV", "");
    expect((await queueAgentTaskAction({ status: "idle" }, form({ engine: "bash" }))).status).toBe("invalid");
    expect(queueMock).not.toHaveBeenCalled();
  });

  it("asks to turn on the assistants module first", async () => {
    vi.stubEnv("MCP_ENABLED", "false");
    expect((await queueAgentTaskAction({ status: "idle" }, form())).status).toBe("assistants-off");
  });
});
