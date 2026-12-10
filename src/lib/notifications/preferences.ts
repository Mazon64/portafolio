import { z } from "zod";

// What the owner can be told by email and how. Shared by the server and the
// Settings form, so it holds no server code.

export const alertTypes = ["cv_viewed", "agent_task", "delivery_problem", "new_matches", "follow_ups", "mailbox", "system"] as const;
export type AlertType = (typeof alertTypes)[number];

export const alertModes = ["instant", "digest", "off"] as const;
export type AlertMode = (typeof alertModes)[number];
export type AlertPreferences = Record<AlertType, AlertMode>;

// These happen while someone uses the site, so they can arrive right away. The rest
// come out of the daily jobs and only make sense in the summary.
export const instantAlertTypes: readonly AlertType[] = ["cv_viewed", "agent_task", "delivery_problem"];

export const defaultAlertPreferences: AlertPreferences = {
  cv_viewed: "instant",
  agent_task: "instant",
  delivery_problem: "instant",
  new_matches: "digest",
  follow_ups: "digest",
  mailbox: "digest",
  system: "digest",
};

export const defaultMinScore = 70;
export const minScoreRange = { min: 40, max: 95 } as const;

export function modesFor(type: AlertType): readonly AlertMode[] {
  return instantAlertTypes.includes(type) ? alertModes : (["digest", "off"] as const);
}

function allowed(type: AlertType, mode: unknown): mode is AlertMode {
  return typeof mode === "string" && (modesFor(type) as readonly string[]).includes(mode);
}

// Unknown types are dropped and invalid modes fall back to the default, so a newer
// or older release can read what another one saved.
export function readAlertPreferences(value: unknown): AlertPreferences {
  const source = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return Object.fromEntries(alertTypes.map((type) => [type, allowed(type, source[type]) ? source[type] : defaultAlertPreferences[type]])) as AlertPreferences;
}

const preferencesSchema = z
  .object(Object.fromEntries(alertTypes.map((type) => [type, z.enum(alertModes)])) as Record<AlertType, z.ZodEnum<{ instant: "instant"; digest: "digest"; off: "off" }>>)
  .strict()
  .refine((preferences) => alertTypes.every((type) => allowed(type, preferences[type])), { message: "summary-only alert set to instant" });

// An IANA zone the runtime knows, such as America/Mexico_City.
export function validTimeZone(value: string) {
  if (!/^[A-Za-z0-9_+\-/]{1,64}$/.test(value)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const alertSettingsSchema = z.object({
  locale: z.enum(["es", "en"]),
  timeZone: z.string().refine(validTimeZone),
  minScore: z.number().int().min(minScoreRange.min).max(minScoreRange.max),
  preferences: preferencesSchema,
});
export type AlertSettingsInput = z.infer<typeof alertSettingsSchema>;
