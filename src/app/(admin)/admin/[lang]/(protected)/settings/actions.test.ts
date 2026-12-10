import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ admin: vi.fn(), save: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => ({}) }));
vi.mock("@/lib/auth/authorization", () => ({ requireAdmin: m.admin }));
vi.mock("@/data/admin/ai-settings", () => ({ saveAiSettings: m.save, AiSettingsUnavailableError: class extends Error {} }));

import { saveAiSettingsAction } from "./actions";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("AI settings action", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    m.admin.mockResolvedValue({});
    m.save.mockResolvedValue("2026-12-09T10:00:00.000Z");
    vi.stubEnv("CMS_WRITES_ENABLED", "true");
    vi.stubEnv("GEMINI_API_KEYS", "key");
    vi.stubEnv("ANTHROPIC_API_KEY", "key");
    vi.stubEnv("OPENAI_API_KEY", "");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("stores one provider per task", async () => {
    const state = await saveAiSettingsAction({ status: "idle", updatedAt: null }, form({
      updatedAt: "", documentsProvider: "anthropic", documentsModel: "", documentsEffort: "high", projectsProvider: "gemini", projectsModel: "gemini-lite",
    }));
    expect(state).toEqual({ status: "success", updatedAt: "2026-12-09T10:00:00.000Z" });
    expect(m.save).toHaveBeenCalledWith({ documents: { provider: "anthropic", effort: "high" }, projects: { provider: "gemini", model: "gemini-lite" } }, null);
  });

  it("refuses providers without credentials and malformed model names", async () => {
    const base = { updatedAt: "", documentsProvider: "gemini", projectsProvider: "gemini" };
    expect((await saveAiSettingsAction({ status: "idle", updatedAt: null }, form({ ...base, documentsProvider: "openai" }))).status).toBe("invalid");
    expect((await saveAiSettingsAction({ status: "idle", updatedAt: null }, form({ ...base, projectsModel: "rm -rf /" }))).status).toBe("invalid");
    expect(m.save).not.toHaveBeenCalled();
  });

  it("reports conflicts and disabled writes", async () => {
    const values = { updatedAt: "2026-12-01T00:00:00.000Z", documentsProvider: "gemini", projectsProvider: "gemini" };
    m.save.mockResolvedValue(null);
    expect((await saveAiSettingsAction({ status: "idle", updatedAt: "x" }, form(values)))).toEqual({ status: "conflict", updatedAt: "x" });
    vi.stubEnv("CMS_WRITES_ENABLED", "false");
    expect((await saveAiSettingsAction({ status: "idle", updatedAt: "x" }, form(values))).status).toBe("disabled");
  });
});
