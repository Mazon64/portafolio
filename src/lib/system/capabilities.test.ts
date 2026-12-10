import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { AI_PROVIDER, getModuleStatus, missingServerBasics } from "./capabilities";

const providerKeys = ["GEMINI_API_KEYS", "ANTHROPIC_API_KEY", "OPENAI_API_KEY", "OPENAI_COMPATIBLE_BASE_URL"];

describe("module status", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is off until enabled, then names the missing Settings fields without values", async () => {
    for (const name of providerKeys) vi.stubEnv(name, "");
    vi.stubEnv("RESEND_API_KEY", "super-secret-value");
    vi.stubEnv("CONTACT_DELIVERY_ENABLED", "");
    let status = await getModuleStatus();
    expect(status.CONTACT_DELIVERY_ENABLED.state).toBe("off");

    vi.stubEnv("CONTACT_DELIVERY_ENABLED", "true");
    vi.stubEnv("DOCUMENT_GENERATION_ENABLED", "true");
    status = await getModuleStatus();
    expect(status.CONTACT_DELIVERY_ENABLED).toEqual({ state: "partial", missing: ["CONTACT_FROM_EMAIL", "CONTACT_TO_EMAIL", "TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"] });
    expect(status.DOCUMENT_GENERATION_ENABLED).toEqual({ state: "partial", missing: [AI_PROVIDER] });
    expect(JSON.stringify(status)).not.toContain("super-secret-value");
  });

  it("is ready with any single AI provider", async () => {
    for (const name of providerKeys) vi.stubEnv(name, "");
    vi.stubEnv("DOCUMENT_GENERATION_ENABLED", "true");
    vi.stubEnv("ANTHROPIC_API_KEY", "key");
    expect((await getModuleStatus()).DOCUMENT_GENERATION_ENABLED).toEqual({ state: "ready", missing: [] });
  });

  it("mentions hosting basics only when they are missing", () => {
    vi.stubEnv("SITE_URL", "");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "portfolio.example");
    vi.stubEnv("CRON_SECRET", "cron");
    expect(missingServerBasics()).toEqual([]);
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
    vi.stubEnv("CRON_SECRET", "");
    expect(missingServerBasics()).toEqual(["site", "cron"]);
  });
});
