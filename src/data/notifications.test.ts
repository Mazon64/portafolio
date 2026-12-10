import { beforeEach, describe, expect, it, vi } from "vitest";

import { Prisma } from "@/generated/prisma/client";

const db = vi.hoisted(() => ({
  notificationSettings: { findUnique: vi.fn() },
  notificationLog: { create: vi.fn(), updateMany: vi.fn() },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => db }));

import { defaultAlertPreferences } from "@/lib/notifications/preferences";
import { claimNotification, readNotificationSettings, recordNotification } from "./notifications";

const prismaError = (code: string) => new Prisma.PrismaClientKnownRequestError("error", { code, clientVersion: "test" });

describe("notification data", () => {
  beforeEach(() => {
    db.notificationSettings.findUnique.mockReset();
    db.notificationLog.create.mockReset().mockResolvedValue({});
    db.notificationLog.updateMany.mockReset().mockResolvedValue({ count: 0 });
  });

  it("reads saved settings and repairs what it does not understand", async () => {
    db.notificationSettings.findUnique.mockResolvedValue({ locale: "EN", preferences: { cv_viewed: "off", system: "instant" }, minScore: 80, timeZone: "Nowhere/Land", lastDigestAt: null, updatedAt: new Date("2026-12-10T10:00:00Z") });
    const settings = await readNotificationSettings();
    expect(settings).toMatchObject({ available: true, locale: "en", minScore: 80, timeZone: "UTC", updatedAt: "2026-12-10T10:00:00.000Z" });
    expect(settings.preferences).toEqual({ ...defaultAlertPreferences, cv_viewed: "off" });
  });

  it("uses the defaults before the first save and stays quiet before the migration", async () => {
    db.notificationSettings.findUnique.mockResolvedValueOnce(null);
    expect(await readNotificationSettings()).toMatchObject({ available: true, preferences: defaultAlertPreferences, minScore: 70 });
    db.notificationSettings.findUnique.mockRejectedValueOnce(prismaError("P2021"));
    expect((await readNotificationSettings()).available).toBe(false);
  });

  it("reserves each email once and lets a failed one be retried", async () => {
    expect(await claimNotification("cv:1", "cv_viewed")).toBe(true);
    db.notificationLog.create.mockRejectedValue(prismaError("P2002"));
    expect(await claimNotification("cv:1", "cv_viewed")).toBe(false);
    db.notificationLog.updateMany.mockResolvedValueOnce({ count: 1 });
    expect(await claimNotification("cv:1", "cv_viewed")).toBe(true);
    expect(db.notificationLog.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: { dedupeKey: "cv:1", status: "FAILED" } }));
  });

  it("records a contact message once, even before the migration", async () => {
    await recordNotification("contact:1", "contact", "email-1");
    expect(db.notificationLog.create).toHaveBeenCalledWith({ data: { dedupeKey: "contact:1", kind: "contact", providerId: "email-1", status: "SENT" } });
    db.notificationLog.create.mockRejectedValueOnce(prismaError("P2002"));
    await expect(recordNotification("contact:1", "contact", "email-1")).resolves.toBeUndefined();
    db.notificationLog.create.mockRejectedValueOnce(prismaError("P2021"));
    await expect(recordNotification("contact:2", "contact", null)).resolves.toBeUndefined();
  });
});
