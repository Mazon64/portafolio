import { describe, expect, it } from "vitest";

import { alertSettingsSchema, defaultAlertPreferences, modesFor, readAlertPreferences, validTimeZone } from "./preferences";

describe("alert preferences", () => {
  it("fills missing and invalid choices with the defaults", () => {
    expect(readAlertPreferences(null)).toEqual(defaultAlertPreferences);
    const read = readAlertPreferences({ cv_viewed: "off", new_matches: "instant", system: "loud", unknown: "digest" });
    expect(read.cv_viewed).toBe("off");
    // A summary-only alert cannot be sent right away; the default stays.
    expect(read.new_matches).toBe("digest");
    expect(read.system).toBe("digest");
    expect(read).not.toHaveProperty("unknown");
  });

  it("offers right away only for alerts that happen during a request", () => {
    expect(modesFor("cv_viewed")).toEqual(["instant", "digest", "off"]);
    expect(modesFor("follow_ups")).toEqual(["digest", "off"]);
  });

  it("validates what Settings saves", () => {
    const valid = { locale: "es", timeZone: "America/Mexico_City", minScore: 70, preferences: defaultAlertPreferences };
    expect(alertSettingsSchema.safeParse(valid).success).toBe(true);
    expect(alertSettingsSchema.safeParse({ ...valid, preferences: { ...defaultAlertPreferences, mailbox: "instant" } }).success).toBe(false);
    expect(alertSettingsSchema.safeParse({ ...valid, minScore: 20 }).success).toBe(false);
    expect(alertSettingsSchema.safeParse({ ...valid, timeZone: "Mars/Olympus" }).success).toBe(false);
    expect(alertSettingsSchema.safeParse({ ...valid, preferences: { ...defaultAlertPreferences, extra: "off" } }).success).toBe(false);
  });

  it("accepts only time zones the runtime knows", () => {
    expect(validTimeZone("UTC")).toBe(true);
    expect(validTimeZone("Europe/Madrid")).toBe(true);
    expect(validTimeZone("../etc")).toBe(false);
    expect(validTimeZone("")).toBe(false);
  });
});
