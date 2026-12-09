import "server-only";

import { isCmsWriteEnabled } from "@/config/env";
import { anyAiProviderConfigured, geminiConfigured, providerVariables } from "@/lib/ai/providers";

export type CapabilityKey = "cms" | "auth" | "site" | "ai" | "documents" | "projects" | "rag" | "chat" | "contact" | "cron";
export type CapabilityState = "ready" | "partial" | "off";
export type Capability = { key: CapabilityKey; state: CapabilityState; missing: string[]; flag?: string };

const present = (name: string) => Boolean(process.env[name]?.trim());
const flagOn = (name: string) => process.env[name]?.trim() === "true";
const anyAi = Object.values(providerVariables).map((names) => names.join(" + ")).join(" | ");

function evaluate(key: CapabilityKey, { flag, required = [], extra = [] }: { flag?: string; required?: string[]; extra?: Array<[boolean, string]> }): Capability {
  const missing = [...required.filter((name) => !present(name)), ...extra.filter(([ok]) => !ok).map(([, label]) => label)];
  const total = required.length + extra.length;
  // A feature behind a flag is off until enabled, then partial while anything is missing.
  // Without a flag it is off only when none of its requirements are present.
  const state: CapabilityState = flag
    ? !flagOn(flag) ? "off" : missing.length ? "partial" : "ready"
    : !missing.length ? "ready" : missing.length < total ? "partial" : "off";
  return { key, state, missing, ...(flag && !flagOn(flag) ? { flag } : {}) };
}

// Names of missing variables only; values are never read into the result.
export function getCapabilities(): Capability[] {
  const cms = isCmsWriteEnabled();
  return [
    { key: "cms", state: cms ? "ready" : "off", missing: [], ...(cms ? {} : { flag: "CMS_WRITES_ENABLED" }) },
    evaluate("auth", { required: ["AUTH_SECRET", "AUTH_GITHUB_ID", "AUTH_GITHUB_SECRET", "ADMIN_GITHUB_ID"] }),
    evaluate("site", { required: ["SITE_URL", "NEXTAUTH_URL"] }),
    evaluate("ai", { extra: [[anyAiProviderConfigured(), anyAi]] }),
    evaluate("documents", { flag: "DOCUMENT_GENERATION_ENABLED", extra: [[cms, "CMS_WRITES_ENABLED"], [anyAiProviderConfigured(), anyAi]] }),
    evaluate("projects", { flag: "PROJECT_INTEGRATION_ENABLED", required: ["GITHUB_APP_ID", "GITHUB_APP_PRIVATE_KEY", "GITHUB_APP_WEBHOOK_SECRET"], extra: [[cms, "CMS_WRITES_ENABLED"], [anyAiProviderConfigured(), anyAi]] }),
    evaluate("rag", { flag: "PROJECT_RAG_ENABLED", extra: [[flagOn("PROJECT_INTEGRATION_ENABLED"), "PROJECT_INTEGRATION_ENABLED"], [geminiConfigured(), "GEMINI_API_KEYS"]] }),
    evaluate("chat", { flag: "CHAT_ENABLED", extra: [[cms, "CMS_WRITES_ENABLED"], [geminiConfigured(), "GEMINI_API_KEYS"]] }),
    evaluate("contact", { flag: "CONTACT_DELIVERY_ENABLED", required: ["RESEND_API_KEY", "CONTACT_FROM_EMAIL", "CONTACT_TO_EMAIL", "TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"] }),
    evaluate("cron", { required: ["CRON_SECRET"] }),
  ];
}
