import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ rows: [] as Array<{ key: string; value: string; secret: boolean }>, fail: false }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  getPrisma: () => ({
    platformSetting: {
      findMany: async () => {
        if (db.fail) throw Object.assign(new Error("missing table"), { code: "P2021" });
        return db.rows;
      },
    },
  }),
}));

import { encryptSecret } from "@/lib/security/secrets";
import { contactConfiguration, isDocumentGenerationEnabled, isGmailSyncEnabled, isJobSearchEnabled } from "./features";
import { clearPlatformSettingsCache, describePlatformFields, platformValue } from "./settings";

beforeEach(() => {
  db.rows = [];
  db.fail = false;
  clearPlatformSettingsCache();
});
afterEach(() => vi.unstubAllEnvs());

describe("document generation switch", () => {
  it("requires writes, an explicit generation flag, and AI provider credentials", async () => {
    vi.stubEnv("CMS_WRITES_ENABLED", "true");
    vi.stubEnv("DOCUMENT_GENERATION_ENABLED", "true");
    vi.stubEnv("GEMINI_API_KEYS", "secret-a, secret-b");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(await isDocumentGenerationEnabled()).toBe(true);

    vi.stubEnv("VERCEL_ENV", "preview");
    expect(await isDocumentGenerationEnabled()).toBe(false);
  });

  it("rejects an empty Gemini key pool", async () => {
    vi.stubEnv("CMS_WRITES_ENABLED", "true");
    vi.stubEnv("DOCUMENT_GENERATION_ENABLED", "true");
    vi.stubEnv("GEMINI_API_KEYS", " ,\n");
    vi.stubEnv("VERCEL_ENV", "production");

    expect(await isDocumentGenerationEnabled()).toBe(false);
  });

  it("accepts any configured AI provider, not only Gemini", async () => {
    vi.stubEnv("CMS_WRITES_ENABLED", "true");
    vi.stubEnv("DOCUMENT_GENERATION_ENABLED", "true");
    vi.stubEnv("GEMINI_API_KEYS", "");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    expect(await isDocumentGenerationEnabled()).toBe(true);

    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("OPENAI_COMPATIBLE_BASE_URL", "http://localhost:11434/v1");
    expect(await isDocumentGenerationEnabled()).toBe(false);
    vi.stubEnv("OPENAI_COMPATIBLE_MODEL", "llama3.3");
    expect(await isDocumentGenerationEnabled()).toBe(true);
  });
});

describe("settings saved from the panel", () => {
  beforeEach(() => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("CMS_WRITES_ENABLED", "true");
    vi.stubEnv("INTEGRATIONS_ENCRYPTION_KEY", "");
    vi.stubEnv("AUTH_SECRET", "production-auth-secret-value");
  });

  it("prefers saved values, decrypts secrets and falls back to variables", async () => {
    vi.stubEnv("RESEND_API_KEY", "env-key");
    vi.stubEnv("CONTACT_TO_EMAIL", "owner@example.com");
    expect(await platformValue("RESEND_API_KEY")).toBe("env-key");
    db.rows = [{ key: "RESEND_API_KEY", value: encryptSecret("panel-key"), secret: true }];
    clearPlatformSettingsCache();
    expect(await platformValue("RESEND_API_KEY")).toBe("panel-key");
    expect(await platformValue("CONTACT_TO_EMAIL")).toBe("owner@example.com");
  });

  it("lets an explicit switch in the panel turn a module off", async () => {
    vi.stubEnv("JOB_SEARCH_ENABLED", "true");
    expect(await isJobSearchEnabled()).toBe(true);
    db.rows = [{ key: "JOB_SEARCH_ENABLED", value: "false", secret: false }];
    clearPlatformSettingsCache();
    expect(await isJobSearchEnabled()).toBe(false);
  });

  it("enables Gmail with panel credentials and the derived key", async () => {
    db.rows = [
      { key: "JOB_SEARCH_ENABLED", value: "true", secret: false },
      { key: "GMAIL_SYNC_ENABLED", value: "true", secret: false },
      { key: "GOOGLE_CLIENT_ID", value: "client.apps.googleusercontent.com", secret: false },
      { key: "GOOGLE_CLIENT_SECRET", value: encryptSecret("google-secret"), secret: true },
    ];
    expect(await isGmailSyncEnabled()).toBe(true);
  });

  it("ignores the database in Preview and unreadable secrets", async () => {
    db.rows = [
      { key: "CONTACT_DELIVERY_ENABLED", value: "true", secret: false },
      { key: "RESEND_API_KEY", value: "v1:broken:value:here", secret: true },
    ];
    const fields = await describePlatformFields(["RESEND_API_KEY", "CONTACT_DELIVERY_ENABLED"]);
    expect(fields).toEqual([
      { key: "RESEND_API_KEY", source: "none", secret: true, value: null, unreadable: true },
      { key: "CONTACT_DELIVERY_ENABLED", source: "panel", secret: false, value: "true", unreadable: false },
    ]);
    vi.stubEnv("VERCEL_ENV", "preview");
    clearPlatformSettingsCache();
    expect(await platformValue("CONTACT_DELIVERY_ENABLED")).toBeUndefined();
    expect(await contactConfiguration()).toBeNull();
  });

  it("keeps working from variables when the table does not exist yet", async () => {
    db.fail = true;
    vi.stubEnv("GEMINI_MODEL", "gemini-env");
    expect(await platformValue("GEMINI_MODEL")).toBe("gemini-env");
  });
});
