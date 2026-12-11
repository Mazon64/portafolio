import type { AlertPreferences } from "@/lib/notifications/preferences";

export type SavedAlertSettings = { locale: "es" | "en"; minScore: number; preferences: AlertPreferences };

export type AlertSettingsState = {
  status: "idle" | "success" | "invalid" | "disabled" | "conflict" | "unavailable" | "error";
  updatedAt: string | null;
  // What was just saved: the form shows it again after React resets the fields.
  saved?: SavedAlertSettings;
};

export type AlertCheckState = {
  status: "idle" | "sent" | "empty" | "unconfigured" | "off" | "failed" | "disabled" | "error";
};
