import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => ({ aiSettings: { findUnique: async () => { throw new Error("missing table"); } } }) }));

import { aiTaskSettingsSchema, generationSignature, readAiTaskSettings, resolveTaskSetting } from "./settings";

describe("AI task settings", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("keeps a configured choice and falls back when its credentials are missing", async () => {
    vi.stubEnv("GEMINI_API_KEYS", "key");
    vi.stubEnv("GEMINI_MODEL", "gemini-test");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(await resolveTaskSetting({ provider: "anthropic", model: "claude-x", effort: "high" })).toEqual({ provider: "gemini", model: "gemini-test", effort: "medium" });
    vi.stubEnv("ANTHROPIC_API_KEY", "key");
    expect(await resolveTaskSetting({ provider: "anthropic", model: "claude-x", effort: "high" })).toEqual({ provider: "anthropic", model: "claude-x", effort: "high" });
  });

  it("returns null without any provider and signs Gemini with the bare model", async () => {
    for (const name of ["GEMINI_API_KEYS", "ANTHROPIC_API_KEY", "OPENAI_API_KEY", "OPENAI_COMPATIBLE_BASE_URL"]) vi.stubEnv(name, "");
    expect(await resolveTaskSetting(undefined)).toBeNull();
    expect(generationSignature(null)).toBe("unconfigured");
    expect(generationSignature({ provider: "gemini", model: "g", effort: "medium" })).toBe("g");
    expect(generationSignature({ provider: "openai", model: "o", effort: "medium" })).toBe("openai:o");
  });

  it("validates stored settings and tolerates a missing table", async () => {
    expect(aiTaskSettingsSchema.safeParse({ documents: { provider: "anthropic", model: "bad model!" } }).success).toBe(false);
    expect(aiTaskSettingsSchema.safeParse({ documents: { provider: "openai", model: "" } }).success).toBe(true);
    await expect(readAiTaskSettings()).resolves.toEqual({});
  });
});
