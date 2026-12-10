import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ requireAdmin: vi.fn(), save: vi.fn(), check: vi.fn(), digest: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/authorization", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("@/data/notifications", () => ({ NotificationsUnavailableError: class extends Error {}, saveNotificationSettings: mocks.save }));
vi.mock("@/lib/notifications/check", () => ({ sendSenderCheck: mocks.check }));
vi.mock("@/lib/notifications/digest", () => ({ sendDailyDigest: mocks.digest }));

import { defaultAlertPreferences } from "@/lib/notifications/preferences";
import { saveAlertSettingsAction, sendAlertCheckAction } from "./alert-actions";

function form(values: Record<string, string> = {}) {
  const data = new FormData();
  for (const [key, value] of Object.entries({ locale: "es", timeZone: "America/Mexico_City", minScore: "75", updatedAt: "", ...defaultAlertPreferences, ...values })) data.set(key, value);
  return data;
}
const idle = { status: "idle" as const, updatedAt: null };

describe("alert settings actions", () => {
  beforeEach(() => {
    vi.stubEnv("CMS_WRITES_ENABLED", "true");
    vi.stubEnv("VERCEL_ENV", "");
    mocks.requireAdmin.mockReset().mockResolvedValue(undefined);
    mocks.save.mockReset().mockResolvedValue("2026-12-10T10:00:00.000Z");
    mocks.check.mockReset().mockResolvedValue("sent");
    mocks.digest.mockReset().mockResolvedValue({ status: "empty", items: 0 });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("saves the owner's choices", async () => {
    expect(await saveAlertSettingsAction(idle, form({ cv_viewed: "off" }))).toEqual({
      status: "success",
      updatedAt: "2026-12-10T10:00:00.000Z",
      saved: { locale: "es", minScore: 75, preferences: { ...defaultAlertPreferences, cv_viewed: "off" } },
    });
    expect(mocks.save).toHaveBeenCalledWith({ locale: "es", timeZone: "America/Mexico_City", minScore: 75, preferences: { ...defaultAlertPreferences, cv_viewed: "off" } }, null);
  });

  it("refuses visitors, read-only environments and invalid choices", async () => {
    mocks.requireAdmin.mockRejectedValueOnce(new Error("no"));
    expect((await saveAlertSettingsAction(idle, form())).status).toBe("error");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect((await saveAlertSettingsAction(idle, form())).status).toBe("disabled");
    expect((await sendAlertCheckAction({ status: "idle" }, form({ target: "alerts" }))).status).toBe("disabled");
    vi.stubEnv("VERCEL_ENV", "");
    expect((await saveAlertSettingsAction(idle, form({ follow_ups: "instant" }))).status).toBe("invalid");
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.check).not.toHaveBeenCalled();
  });

  it("reports a conflict when another tab saved first", async () => {
    mocks.save.mockResolvedValueOnce(null);
    expect((await saveAlertSettingsAction(idle, form({ updatedAt: "2026-12-09T10:00:00.000Z" }))).status).toBe("conflict");
  });

  it("sends tests and the summary on demand", async () => {
    expect(await sendAlertCheckAction({ status: "idle" }, form({ target: "applications" }))).toEqual({ status: "sent" });
    expect(mocks.check).toHaveBeenCalledWith("applications");
    expect(await sendAlertCheckAction({ status: "idle" }, form({ target: "digest" }))).toEqual({ status: "empty" });
    expect(mocks.digest).toHaveBeenCalledWith({ manual: true });
    mocks.digest.mockResolvedValueOnce({ status: "disabled", items: 0 });
    expect(await sendAlertCheckAction({ status: "idle" }, form({ target: "digest" }))).toEqual({ status: "off" });
    expect(await sendAlertCheckAction({ status: "idle" }, form({ target: "everyone" }))).toEqual({ status: "error" });
  });
});
