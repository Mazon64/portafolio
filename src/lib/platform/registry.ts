// Settings an administrator manages from the panel. Keys keep the names of the hosting
// variables older releases used, so a production deployment can import them once.
export const platformGroups = ["modules", "ai", "email", "google", "github", "storage"] as const;
export type PlatformGroup = (typeof platformGroups)[number];

type FieldFormat = "flag" | "secret" | "keys" | "model" | "url" | "email" | "sender" | "id" | "slug" | "numeric" | "pem";
type FieldDefinition = { group: PlatformGroup; format: FieldFormat };

export const platformFields = {
  DOCUMENT_GENERATION_ENABLED: { group: "modules", format: "flag" },
  JOB_SEARCH_ENABLED: { group: "modules", format: "flag" },
  GMAIL_SYNC_ENABLED: { group: "modules", format: "flag" },
  MCP_ENABLED: { group: "modules", format: "flag" },
  PROJECT_INTEGRATION_ENABLED: { group: "modules", format: "flag" },
  PROJECT_RAG_ENABLED: { group: "modules", format: "flag" },
  CHAT_ENABLED: { group: "modules", format: "flag" },
  CONTACT_DELIVERY_ENABLED: { group: "modules", format: "flag" },
  EMAIL_ALERTS_ENABLED: { group: "modules", format: "flag" },

  GEMINI_API_KEYS: { group: "ai", format: "keys" },
  GEMINI_MODEL: { group: "ai", format: "model" },
  GEMINI_DIGEST_MODEL: { group: "ai", format: "model" },
  ANTHROPIC_API_KEY: { group: "ai", format: "secret" },
  ANTHROPIC_MODEL: { group: "ai", format: "model" },
  OPENAI_API_KEY: { group: "ai", format: "secret" },
  OPENAI_MODEL: { group: "ai", format: "model" },
  OPENAI_COMPATIBLE_BASE_URL: { group: "ai", format: "url" },
  OPENAI_COMPATIBLE_API_KEY: { group: "ai", format: "secret" },
  OPENAI_COMPATIBLE_MODEL: { group: "ai", format: "model" },

  RESEND_API_KEY: { group: "email", format: "secret" },
  CONTACT_FROM_EMAIL: { group: "email", format: "sender" },
  CONTACT_TO_EMAIL: { group: "email", format: "email" },
  APPLICATION_FROM_EMAIL: { group: "email", format: "sender" },
  RESEND_WEBHOOK_SECRET: { group: "email", format: "secret" },
  TURNSTILE_SITE_KEY: { group: "email", format: "id" },
  TURNSTILE_SECRET_KEY: { group: "email", format: "secret" },

  GOOGLE_CLIENT_ID: { group: "google", format: "id" },
  GOOGLE_CLIENT_SECRET: { group: "google", format: "secret" },

  PROJECT_GITHUB_TOKEN: { group: "github", format: "secret" },
  GITHUB_APP_ID: { group: "github", format: "numeric" },
  GITHUB_APP_SLUG: { group: "github", format: "slug" },
  GITHUB_APP_PRIVATE_KEY: { group: "github", format: "pem" },
  GITHUB_APP_WEBHOOK_SECRET: { group: "github", format: "secret" },
  GITHUB_WEBHOOK_SECRET: { group: "github", format: "secret" },

  PROJECT_MEDIA_STORAGE_URL: { group: "storage", format: "url" },
  PROJECT_MEDIA_STORAGE_BUCKET: { group: "storage", format: "slug" },
  PROJECT_MEDIA_STORAGE_KEY: { group: "storage", format: "secret" },
} as const satisfies Record<string, FieldDefinition>;

export type PlatformKey = keyof typeof platformFields;
export type PlatformFlag = { [K in PlatformKey]: (typeof platformFields)[K]["format"] extends "flag" ? K : never }[PlatformKey];

export const platformKeys = Object.keys(platformFields) as PlatformKey[];

export function isPlatformKey(value: string): value is PlatformKey {
  return Object.hasOwn(platformFields, value);
}

// Secrets are encrypted at rest and never sent back to the browser.
export function isSecretField(key: PlatformKey) {
  return ["secret", "keys", "pem"].includes(platformFields[key].format);
}

export function fieldsOf(group: PlatformGroup): PlatformKey[] {
  return platformKeys.filter((key) => platformFields[key].group === group);
}

const patterns: Partial<Record<FieldFormat, RegExp>> = {
  model: /^[\w.:/-]{1,120}$/,
  email: /^[^\s<>@]{1,64}@[^\s<>@]{1,190}\.[^\s<>@]{2,}$/,
  sender: /^(?:[^<>\r\n"]{1,80} ?<[^\s<>@]{1,64}@[^\s<>@]{1,190}\.[^\s<>@]{2,}>|[^\s<>@]{1,64}@[^\s<>@]{1,190}\.[^\s<>@]{2,})$/,
  id: /^[\w.-]{1,300}$/,
  slug: /^[a-z0-9-]{1,63}$/,
  numeric: /^[1-9]\d{0,19}$/,
};

// Shape checks only: the services themselves decide whether a credential works.
export function validFieldValue(key: PlatformKey, value: string): boolean {
  const format = platformFields[key].format;
  if (format === "flag") return value === "true" || value === "false";
  if (!value || value.length > 8_000 || value.includes("\0")) return false;
  if (format === "url") {
    try {
      const url = new URL(value);
      return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password && !url.hash && value.length <= 500;
    } catch {
      return false;
    }
  }
  if (format === "pem") return /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(value.replace(/\\n/g, "\n"));
  if (format === "secret") return !/[\r\n]/.test(value) && value.length <= 2_000;
  if (format === "keys") return value.split(/[,\r\n]+/).some((part) => part.trim());
  return patterns[format]?.test(value) ?? false;
}

// How each credentials group is laid out in Settings.
export const platformSections = {
  ai: [
    { id: "gemini", keys: ["GEMINI_API_KEYS", "GEMINI_MODEL", "GEMINI_DIGEST_MODEL"] },
    { id: "anthropic", keys: ["ANTHROPIC_API_KEY", "ANTHROPIC_MODEL"] },
    { id: "openai", keys: ["OPENAI_API_KEY", "OPENAI_MODEL"] },
    { id: "compatible", keys: ["OPENAI_COMPATIBLE_BASE_URL", "OPENAI_COMPATIBLE_MODEL", "OPENAI_COMPATIBLE_API_KEY"] },
  ],
  email: [
    { id: "resend", keys: ["RESEND_API_KEY", "CONTACT_TO_EMAIL", "CONTACT_FROM_EMAIL", "APPLICATION_FROM_EMAIL", "RESEND_WEBHOOK_SECRET"] },
    { id: "turnstile", keys: ["TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"] },
  ],
  google: [{ id: "google", keys: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"] }],
  github: [
    { id: "githubApp", keys: ["GITHUB_APP_ID", "GITHUB_APP_SLUG", "GITHUB_APP_WEBHOOK_SECRET", "GITHUB_APP_PRIVATE_KEY"] },
    { id: "githubToken", keys: ["PROJECT_GITHUB_TOKEN", "GITHUB_WEBHOOK_SECRET"] },
  ],
  storage: [{ id: "storage", keys: ["PROJECT_MEDIA_STORAGE_URL", "PROJECT_MEDIA_STORAGE_BUCKET", "PROJECT_MEDIA_STORAGE_KEY"] }],
} as const satisfies Record<Exclude<PlatformGroup, "modules">, ReadonlyArray<{ id: string; keys: readonly PlatformKey[] }>>;

export type CredentialGroup = keyof typeof platformSections;
export type PlatformSectionId = (typeof platformSections)[CredentialGroup][number]["id"];
