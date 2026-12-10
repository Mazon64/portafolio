import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ admin: vi.fn(), save: vi.fn(), revalidate: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidate }));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => ({}) }));
vi.mock("@/lib/auth/authorization", () => ({ requireAdmin: m.admin }));
vi.mock("@/lib/platform/settings", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/platform/settings")>()), savePlatformSettings: m.save }));

import { PlatformValueError } from "@/lib/platform/settings";
import { savePlatformSettingsAction } from "./platform-actions";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}
const idle = { status: "idle" as const };

describe("platform settings action", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    m.admin.mockResolvedValue({});
    m.save.mockResolvedValue(undefined);
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("CMS_WRITES_ENABLED", "true");
    vi.stubEnv("AUTH_SECRET", "production-auth-secret-value");
    vi.stubEnv("INTEGRATIONS_ENCRYPTION_KEY", "");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("stores every module switch explicitly", async () => {
    expect(await savePlatformSettingsAction(idle, form({ group: "modules", JOB_SEARCH_ENABLED: "on", MCP_ENABLED: "on" }))).toEqual({ status: "success" });
    const { set, remove } = m.save.mock.calls[0]![0];
    expect(set).toMatchObject({ JOB_SEARCH_ENABLED: "true", MCP_ENABLED: "true", CHAT_ENABLED: "false", CONTACT_DELIVERY_ENABLED: "false" });
    expect(remove).toEqual([]);
    expect(m.revalidate).toHaveBeenCalledWith("/admin/[lang]", "layout");
  });

  it("keeps a blank secret, clears blank plain fields and honors explicit removal", async () => {
    await savePlatformSettingsAction(idle, form({
      group: "email", RESEND_API_KEY: "", CONTACT_FROM_EMAIL: "Portfolio <hello@example.com>", CONTACT_TO_EMAIL: "",
      TURNSTILE_SECRET_KEY: "", "TURNSTILE_SECRET_KEY:clear": "on", APPLICATION_FROM_EMAIL: "  ",
    }));
    const { set, remove } = m.save.mock.calls[0]![0];
    expect(set).toEqual({ CONTACT_FROM_EMAIL: "Portfolio <hello@example.com>" });
    expect(remove).toEqual(expect.arrayContaining(["CONTACT_TO_EMAIL", "APPLICATION_FROM_EMAIL", "TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"]));
    expect(remove).not.toContain("RESEND_API_KEY");
  });

  it("reports the invalid field and never writes without permission or a key", async () => {
    m.save.mockRejectedValueOnce(new PlatformValueError("CONTACT_TO_EMAIL"));
    expect(await savePlatformSettingsAction(idle, form({ group: "email", CONTACT_TO_EMAIL: "not-an-email" }))).toEqual({ status: "invalid", field: "CONTACT_TO_EMAIL" });
    expect((await savePlatformSettingsAction(idle, form({ group: "other" }))).status).toBe("invalid");

    vi.stubEnv("AUTH_SECRET", "");
    expect((await savePlatformSettingsAction(idle, form({ group: "ai", ANTHROPIC_API_KEY: "sk-test" }))).status).toBe("no-key");

    vi.stubEnv("VERCEL_ENV", "preview");
    expect((await savePlatformSettingsAction(idle, form({ group: "modules" }))).status).toBe("disabled");
    m.admin.mockRejectedValueOnce(new Error("forbidden"));
    expect((await savePlatformSettingsAction(idle, form({ group: "modules" }))).status).toBe("error");
    expect(m.save).toHaveBeenCalledTimes(1);
  });
});
