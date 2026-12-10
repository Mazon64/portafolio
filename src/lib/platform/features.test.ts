import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Row = { key: string; value: string; secret: boolean };
const db = vi.hoisted(() => ({ rows: [] as Row[], fail: false, reads: 0 }));
vi.mock("server-only", () => ({}));
vi.unmock("@/lib/platform/settings");
vi.mock("@/lib/prisma", () => {
  const put = (row: Row) => {
    db.rows = [...db.rows.filter((item) => item.key !== row.key), row];
  };
  const client = {
    platformSetting: {
      findMany: async () => {
        db.reads += 1;
        if (db.fail) throw Object.assign(new Error("missing table"), { code: "P2021" });
        return db.rows;
      },
      upsert: async ({ create }: { create: Row }) => put(create),
      create: async ({ data }: { data: Row }) => {
        if (db.rows.some((row) => row.key === data.key)) throw Object.assign(new Error("duplicate"), { code: "P2002" });
        put(data);
      },
    },
    $transaction: async (operations: Array<Promise<unknown>>) => Promise.all(operations),
  };
  return { getPrisma: () => client };
});

import { decryptSecret, encryptSecret } from "@/lib/security/secrets";
import { contactConfiguration, isDocumentGenerationEnabled, isGmailSyncEnabled, isJobSearchEnabled } from "./features";
import { clearPlatformSettingsCache, describePlatformFields, platformValue } from "./settings";

const saved = (values: Record<string, string>) => {
  db.rows = Object.entries(values).map(([key, value]) => {
    const secret = /KEY|SECRET/.test(key) && !key.endsWith("SITE_KEY");
    return { key, value: secret ? encryptSecret(value) : value, secret };
  });
  clearPlatformSettingsCache();
};

beforeEach(() => {
  db.rows = [];
  db.fail = false;
  db.reads = 0;
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("CMS_WRITES_ENABLED", "true");
  vi.stubEnv("AUTH_SECRET", "production-auth-secret-value");
  clearPlatformSettingsCache();
});
afterEach(() => vi.unstubAllEnvs());

describe("document generation switch", () => {
  it("requires writes, the switch and AI provider credentials saved in the panel", async () => {
    saved({ DOCUMENT_GENERATION_ENABLED: "true", GEMINI_API_KEYS: "secret-a, secret-b" });
    expect(await isDocumentGenerationEnabled()).toBe(true);

    vi.stubEnv("VERCEL_ENV", "preview");
    clearPlatformSettingsCache();
    expect(await isDocumentGenerationEnabled()).toBe(false);
  });

  it("rejects an empty Gemini key pool and accepts any configured provider", async () => {
    saved({ DOCUMENT_GENERATION_ENABLED: "true", GEMINI_API_KEYS: " ,\n" });
    expect(await isDocumentGenerationEnabled()).toBe(false);

    saved({ DOCUMENT_GENERATION_ENABLED: "true", ANTHROPIC_API_KEY: "test-key" });
    expect(await isDocumentGenerationEnabled()).toBe(true);

    saved({ DOCUMENT_GENERATION_ENABLED: "true", OPENAI_COMPATIBLE_BASE_URL: "http://localhost:11434/v1" });
    expect(await isDocumentGenerationEnabled()).toBe(false);
    saved({ DOCUMENT_GENERATION_ENABLED: "true", OPENAI_COMPATIBLE_BASE_URL: "http://localhost:11434/v1", OPENAI_COMPATIBLE_MODEL: "llama3.3" });
    expect(await isDocumentGenerationEnabled()).toBe(true);
  });
});

describe("settings saved from the panel", () => {
  it("reads only the panel and decrypts secrets", async () => {
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("RESEND_API_KEY", "variable-key");
    expect(await platformValue("RESEND_API_KEY")).toBeUndefined();
    saved({ RESEND_API_KEY: "panel-key", CONTACT_TO_EMAIL: "owner@example.com" });
    expect(await platformValue("RESEND_API_KEY")).toBe("panel-key");
    expect(await platformValue("CONTACT_TO_EMAIL")).toBe("owner@example.com");
  });

  it("turns a module on and off from its switch", async () => {
    saved({ JOB_SEARCH_ENABLED: "true" });
    expect(await isJobSearchEnabled()).toBe(true);
    saved({ JOB_SEARCH_ENABLED: "false" });
    expect(await isJobSearchEnabled()).toBe(false);
  });

  it("enables Gmail with panel credentials", async () => {
    saved({ JOB_SEARCH_ENABLED: "true", GMAIL_SYNC_ENABLED: "true", GOOGLE_CLIENT_ID: "client.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "google-secret" });
    expect(await isGmailSyncEnabled()).toBe(true);
  });

  it("reports unreadable secrets and ignores the database in Preview", async () => {
    db.rows = [
      { key: "CONTACT_DELIVERY_ENABLED", value: "true", secret: false },
      { key: "RESEND_API_KEY", value: "v1:broken:value:here", secret: true },
    ];
    const fields = await describePlatformFields(["RESEND_API_KEY", "CONTACT_DELIVERY_ENABLED"]);
    expect(fields).toEqual([
      { key: "RESEND_API_KEY", configured: false, secret: true, value: null, unreadable: true },
      { key: "CONTACT_DELIVERY_ENABLED", configured: true, secret: false, value: "true", unreadable: false },
    ]);
    vi.stubEnv("VERCEL_ENV", "preview");
    clearPlatformSettingsCache();
    expect(await platformValue("CONTACT_DELIVERY_ENABLED")).toBeUndefined();
    expect(await contactConfiguration()).toBeNull();
  });

  it("keeps every module off while the table does not exist", async () => {
    db.fail = true;
    expect(await platformValue("GEMINI_MODEL")).toBeUndefined();
    expect(await isJobSearchEnabled()).toBe(false);
  });
});

describe("one-time import of legacy variables", () => {
  it("copies set variables into the panel once, keeps saved values and replaces unreadable ones", async () => {
    vi.stubEnv("RESEND_API_KEY", "legacy-resend");
    vi.stubEnv("TURNSTILE_SITE_KEY", "legacy-site-key");
    vi.stubEnv("CONTACT_DELIVERY_ENABLED", "true");
    vi.stubEnv("CHAT_ENABLED", "false");
    vi.stubEnv("GEMINI_MODEL", "legacy-model");
    vi.stubEnv("CONTACT_TO_EMAIL", "not an email");
    vi.stubEnv("ANTHROPIC_API_KEY", "legacy-anthropic");
    db.rows = [
      { key: "GEMINI_MODEL", value: "panel-model", secret: false },
      { key: "ANTHROPIC_API_KEY", value: "v1:broken:value:here", secret: true },
    ];

    expect(await platformValue("RESEND_API_KEY")).toBe("legacy-resend");
    const byKey = new Map(db.rows.map((row) => [row.key, row]));
    expect(byKey.get("RESEND_API_KEY")).toMatchObject({ secret: true });
    expect(byKey.get("RESEND_API_KEY")!.value).not.toContain("legacy-resend");
    expect(decryptSecret(byKey.get("ANTHROPIC_API_KEY")!.value)).toBe("legacy-anthropic");
    expect(byKey.get("TURNSTILE_SITE_KEY")).toMatchObject({ value: "legacy-site-key", secret: false });
    expect(byKey.get("CONTACT_DELIVERY_ENABLED")).toMatchObject({ value: "true" });
    expect(byKey.get("GEMINI_MODEL")).toMatchObject({ value: "panel-model" });
    expect(byKey.has("CHAT_ENABLED")).toBe(false);
    expect(byKey.has("CONTACT_TO_EMAIL")).toBe(false);
    expect(byKey.has("PLATFORM_ENV_IMPORTED")).toBe(true);

    // With the marker present the variables are never read again.
    db.rows = db.rows.filter((row) => row.key !== "RESEND_API_KEY");
    clearPlatformSettingsCache();
    expect(await platformValue("RESEND_API_KEY")).toBeUndefined();
  });

  it("never imports outside a writable production deployment", async () => {
    vi.stubEnv("RESEND_API_KEY", "legacy-resend");
    for (const [name, value] of [["VERCEL_ENV", "preview"], ["CMS_WRITES_ENABLED", "false"]] as const) {
      vi.stubEnv("VERCEL_ENV", "production");
      vi.stubEnv("CMS_WRITES_ENABLED", "true");
      vi.stubEnv(name, value);
      clearPlatformSettingsCache();
      await platformValue("RESEND_API_KEY");
      expect(db.rows).toEqual([]);
    }
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("CMS_WRITES_ENABLED", "true");
    vi.stubEnv("NODE_ENV", "development");
    clearPlatformSettingsCache();
    await platformValue("RESEND_API_KEY");
    expect(db.rows).toEqual([]);
  });

  it("skips the database entirely when no legacy variable is set", async () => {
    await platformValue("RESEND_API_KEY");
    expect(db.reads).toBe(1);
  });
});
