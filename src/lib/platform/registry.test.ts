import { describe, expect, it } from "vitest";

import { fieldsOf, isSecretField, platformKeys, platformSections, validFieldValue } from "./registry";

describe("platform settings registry", () => {
  it("lays out every credential exactly once", () => {
    const laidOut = Object.values(platformSections).flatMap((sections) => sections.flatMap((section) => [...section.keys]));
    expect(new Set(laidOut).size).toBe(laidOut.length);
    expect([...laidOut, ...fieldsOf("modules")].sort()).toEqual([...platformKeys].sort());
  });

  it("marks credentials as secrets and keeps identifiers readable", () => {
    expect(isSecretField("RESEND_API_KEY")).toBe(true);
    expect(isSecretField("GEMINI_API_KEYS")).toBe(true);
    expect(isSecretField("GITHUB_APP_PRIVATE_KEY")).toBe(true);
    expect(isSecretField("GOOGLE_CLIENT_ID")).toBe(false);
    expect(isSecretField("CONTACT_FROM_EMAIL")).toBe(false);
  });

  it("checks the shape of each value", () => {
    expect(validFieldValue("CONTACT_FROM_EMAIL", "Portfolio <hello@example.com>")).toBe(true);
    expect(validFieldValue("CONTACT_FROM_EMAIL", "hello@example.com")).toBe(true);
    expect(validFieldValue("CONTACT_FROM_EMAIL", "Portfolio <bad>")).toBe(false);
    expect(validFieldValue("CONTACT_TO_EMAIL", "owner@example.com")).toBe(true);
    expect(validFieldValue("CONTACT_TO_EMAIL", "owner")).toBe(false);
    expect(validFieldValue("OPENAI_COMPATIBLE_BASE_URL", "http://localhost:11434/v1")).toBe(true);
    expect(validFieldValue("OPENAI_COMPATIBLE_BASE_URL", "ftp://example.com")).toBe(false);
    expect(validFieldValue("OPENAI_COMPATIBLE_BASE_URL", "https://user:pass@example.com")).toBe(false);
    expect(validFieldValue("GITHUB_APP_ID", "123456")).toBe(true);
    expect(validFieldValue("GITHUB_APP_ID", "12a")).toBe(false);
    expect(validFieldValue("PROJECT_MEDIA_STORAGE_BUCKET", "project-media")).toBe(true);
    expect(validFieldValue("PROJECT_MEDIA_STORAGE_BUCKET", "Project Media")).toBe(false);
    expect(validFieldValue("GITHUB_APP_PRIVATE_KEY", "-----BEGIN RSA PRIVATE KEY-----\\nabc\\n-----END RSA PRIVATE KEY-----")).toBe(true);
    expect(validFieldValue("GITHUB_APP_PRIVATE_KEY", "not a key")).toBe(false);
    expect(validFieldValue("GEMINI_API_KEYS", "a, b\nc")).toBe(true);
    expect(validFieldValue("GEMINI_API_KEYS", " ,\n")).toBe(false);
    expect(validFieldValue("RESEND_API_KEY", "re_line\nbreak")).toBe(false);
    expect(validFieldValue("GEMINI_MODEL", "gemini-3-flash-preview")).toBe(true);
    expect(validFieldValue("GEMINI_MODEL", "rm -rf /")).toBe(false);
    expect(validFieldValue("CHAT_ENABLED", "yes")).toBe(false);
  });
});
