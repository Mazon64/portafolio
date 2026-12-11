"use server";

import { isCmsWriteEnabled } from "@/config/env";
import { NotificationsUnavailableError, saveNotificationSettings } from "@/data/notifications";
import { requireAdmin } from "@/lib/auth/authorization";
import { sendSenderCheck } from "@/lib/notifications/check";
import { sendDailyDigest } from "@/lib/notifications/digest";
import { alertSettingsSchema, alertTypes } from "@/lib/notifications/preferences";
import type { AlertCheckState, AlertSettingsState } from "./alert-form-state";

export async function saveAlertSettingsAction(state: AlertSettingsState, formData: FormData): Promise<AlertSettingsState> {
  try {
    await requireAdmin();
  } catch {
    return { ...state, status: "error" };
  }
  if (!isCmsWriteEnabled()) return { ...state, status: "disabled" };
  const parsed = alertSettingsSchema.safeParse({
    locale: formData.get("locale"),
    timeZone: String(formData.get("timeZone") || "UTC"),
    minScore: Number(formData.get("minScore")),
    preferences: Object.fromEntries(alertTypes.map((type) => [type, formData.get(type)])),
  });
  if (!parsed.success) return { ...state, status: "invalid" };
  try {
    const updatedAt = await saveNotificationSettings(parsed.data, String(formData.get("updatedAt") ?? "") || null);
    if (!updatedAt) return { ...state, status: "conflict" };
    const { locale, minScore, preferences } = parsed.data;
    return { status: "success", updatedAt, saved: { locale, minScore, preferences } };
  } catch (error) {
    if (error instanceof NotificationsUnavailableError) return { ...state, status: "unavailable" };
    console.error("Failed to save alert settings", error instanceof Error ? error.name : "unknown");
    return { ...state, status: "error" };
  }
}

// Test emails and "send me the summary now". They only ever write to the owner.
export async function sendAlertCheckAction(_state: AlertCheckState, formData: FormData): Promise<AlertCheckState> {
  try {
    await requireAdmin();
  } catch {
    return { status: "error" };
  }
  if (!isCmsWriteEnabled()) return { status: "disabled" };
  const target = formData.get("target");
  try {
    if (target === "alerts" || target === "applications") {
      const result = await sendSenderCheck(target);
      return { status: result === "duplicate" ? "sent" : result };
    }
    if (target === "digest") {
      const result = await sendDailyDigest({ manual: true });
      if (result.status === "disabled") return { status: "off" };
      if (result.status === "unavailable") return { status: "error" };
      return { status: result.status === "duplicate" ? "sent" : result.status };
    }
    return { status: "error" };
  } catch (error) {
    console.error("Alert check failed", error instanceof Error ? error.name : "unknown");
    return { status: "error" };
  }
}
