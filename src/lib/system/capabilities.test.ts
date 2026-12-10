import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getCapabilities } from "./capabilities";

const byKey = async () => Object.fromEntries((await getCapabilities()).map((item) => [item.key, item]));

describe("system capabilities", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("names missing settings and switches without exposing values", async () => {
    vi.stubEnv("CMS_WRITES_ENABLED", "true");
    vi.stubEnv("AUTH_SECRET", "super-secret-value");
    vi.stubEnv("AUTH_GITHUB_ID", "");
    vi.stubEnv("CONTACT_DELIVERY_ENABLED", "false");
    for (const name of ["GEMINI_API_KEYS", "ANTHROPIC_API_KEY", "OPENAI_API_KEY", "OPENAI_COMPATIBLE_BASE_URL"]) vi.stubEnv(name, "");
    const capabilities = await byKey();
    expect(capabilities.cms).toMatchObject({ state: "ready" });
    expect(capabilities.auth!.state).toBe("partial");
    expect(capabilities.auth!.missing).toContain("AUTH_GITHUB_ID");
    expect(capabilities.ai!.state).toBe("off");
    expect(capabilities.contact!.flag).toBe("CONTACT_DELIVERY_ENABLED");
    expect(JSON.stringify(await getCapabilities())).not.toContain("super-secret-value");
  });

  it("reports AI ready with any single provider", async () => {
    vi.stubEnv("GEMINI_API_KEYS", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "key");
    expect((await byKey()).ai).toMatchObject({ state: "ready", missing: [] });
  });
});
