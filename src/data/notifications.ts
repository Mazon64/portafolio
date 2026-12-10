import "server-only";

import { Locale, NotificationLogStatus, Prisma } from "@/generated/prisma/client";
import type { Locale as AppLocale } from "@/i18n/config";
import { getPrisma } from "@/lib/prisma";
import { alertSettingsSchema, defaultAlertPreferences, defaultMinScore, readAlertPreferences, validTimeZone, type AlertPreferences, type AlertSettingsInput } from "@/lib/notifications/preferences";

// Email alert settings and the record of what was sent to the owner. Admin pages call
// these after requireAdmin; alerts call them from jobs and requests that already
// checked their own access.

export type NotificationSettingsData = {
  available: boolean;
  locale: AppLocale;
  preferences: AlertPreferences;
  minScore: number;
  timeZone: string;
  lastDigestAt: string | null;
  updatedAt: string | null;
};
export type NotificationLogStatusName = "sending" | "sent" | "failed" | "bounced";
export type NotificationLogData = { id: string; kind: string; status: NotificationLogStatusName; error: string | null; createdAt: string };

export class NotificationsUnavailableError extends Error {}

const missingTable = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2021" || error.code === "P2022");
const duplicate = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

const defaults: NotificationSettingsData = {
  available: true,
  locale: "es",
  preferences: defaultAlertPreferences,
  minScore: defaultMinScore,
  timeZone: "UTC",
  lastDigestAt: null,
  updatedAt: null,
};

export async function readNotificationSettings(): Promise<NotificationSettingsData> {
  try {
    const row = await getPrisma().notificationSettings.findUnique({ where: { key: "main" } });
    if (!row) return defaults;
    return {
      available: true,
      locale: row.locale === Locale.EN ? "en" : "es",
      preferences: readAlertPreferences(row.preferences),
      minScore: row.minScore,
      timeZone: validTimeZone(row.timeZone) ? row.timeZone : "UTC",
      lastDigestAt: row.lastDigestAt?.toISOString() ?? null,
      updatedAt: row.updatedAt.toISOString(),
    };
  } catch (error) {
    // Until the migration runs, alerts stay quiet instead of failing their callers.
    if (missingTable(error)) return { ...defaults, available: false };
    throw error;
  }
}

// Optimistic save: null when someone else saved first.
export async function saveNotificationSettings(input: AlertSettingsInput, updatedAt: string | null): Promise<string | null> {
  const value = alertSettingsSchema.parse(input);
  const data = { locale: value.locale === "en" ? Locale.EN : Locale.ES, minScore: value.minScore, timeZone: value.timeZone, preferences: value.preferences as Prisma.InputJsonValue };
  try {
    return await getPrisma().$transaction(async (tx) => {
      if (updatedAt) {
        const result = await tx.notificationSettings.updateMany({ where: { key: "main", updatedAt: new Date(updatedAt) }, data });
        if (result.count !== 1) return null;
      } else {
        const existing = await tx.notificationSettings.findUnique({ where: { key: "main" }, select: { key: true } });
        if (existing) return null;
        await tx.notificationSettings.create({ data: { key: "main", ...data } });
      }
      const row = await tx.notificationSettings.findUniqueOrThrow({ where: { key: "main" }, select: { updatedAt: true } });
      return row.updatedAt.toISOString();
    });
  } catch (error) {
    if (missingTable(error)) throw new NotificationsUnavailableError();
    throw error;
  }
}

// Moves the summary window forward without touching the owner's choices.
export async function markDigestSent(at: Date) {
  await getPrisma().notificationSettings.upsert({ where: { key: "main" }, create: { key: "main", lastDigestAt: at }, update: { lastDigestAt: at } });
}

// Reserves an email before it is sent. False when it already went out (or is going
// out); a failed attempt can be tried again with the same key.
export async function claimNotification(dedupeKey: string, kind: string): Promise<boolean> {
  const prisma = getPrisma();
  try {
    await prisma.notificationLog.create({ data: { dedupeKey, kind } });
    return true;
  } catch (error) {
    if (!duplicate(error)) throw error;
    const retried = await prisma.notificationLog.updateMany({
      where: { dedupeKey, status: NotificationLogStatus.FAILED },
      data: { status: NotificationLogStatus.SENDING, error: null, createdAt: new Date() },
    });
    return retried.count === 1;
  }
}

export async function finishNotification(dedupeKey: string, outcome: { providerId: string | null } | { error: string }) {
  await getPrisma().notificationLog.update({
    where: { dedupeKey },
    data: "error" in outcome
      ? { status: NotificationLogStatus.FAILED, error: outcome.error.slice(0, 500) }
      : { status: NotificationLogStatus.SENT, providerId: outcome.providerId },
  });
}

// Records an email that was sent elsewhere (the contact form) so it shows in the history.
export async function recordNotification(dedupeKey: string, kind: string, providerId: string | null) {
  try {
    await getPrisma().notificationLog.create({ data: { dedupeKey, kind, providerId, status: NotificationLogStatus.SENT } });
  } catch (error) {
    if (!duplicate(error) && !missingTable(error)) throw error;
  }
}

// A delivery event from Resend for an email to the owner. True when it was one.
export async function markNotificationBounced(providerId: string, reason: string): Promise<boolean> {
  const result = await getPrisma().notificationLog.updateMany({ where: { providerId }, data: { status: NotificationLogStatus.BOUNCED, error: reason.slice(0, 500) } });
  return result.count > 0;
}

export async function listRecentNotifications(limit = 10): Promise<NotificationLogData[] | null> {
  try {
    const rows = await getPrisma().notificationLog.findMany({ orderBy: { createdAt: "desc" }, take: limit });
    return rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      status: row.status.toLowerCase() as NotificationLogStatusName,
      error: row.error,
      createdAt: row.createdAt.toISOString(),
    }));
  } catch (error) {
    if (missingTable(error)) return null;
    throw error;
  }
}

export async function pruneNotifications(now = new Date()) {
  const cutoff = new Date(now.getTime() - 90 * 86_400_000);
  const result = await getPrisma().notificationLog.deleteMany({ where: { createdAt: { lt: cutoff } } });
  return result.count;
}
