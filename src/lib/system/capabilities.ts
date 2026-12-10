import "server-only";

import { integrationKey, isCmsWriteEnabled } from "@/config/env";
import { aiProviders, providerReady } from "@/lib/ai/providers";
import { isPlatformKey, platformKeys, platformValues } from "@/lib/platform/settings";

export type CapabilityKey = "cms" | "auth" | "site" | "ai" | "documents" | "projects" | "rag" | "chat" | "contact" | "jobs" | "gmail" | "mcp" | "cron";
export type CapabilityState = "ready" | "partial" | "off";
// `missing` and `flag` are setting names: Settings fields (configured in the panel)
// or deployment variables. Values are never read into the result.
export type Capability = { key: CapabilityKey; state: CapabilityState; missing: string[]; flag?: string };

// Pseudo-requirement: any one AI provider with credentials.
export const AI_PROVIDER = "AI_PROVIDER";

export async function getCapabilities(): Promise<Capability[]> {
  const values = await platformValues(platformKeys);
  const present = (name: string) => Boolean(isPlatformKey(name) ? values[name] : process.env[name]?.trim());
  const flagOn = (name: string) => (isPlatformKey(name) ? values[name] : process.env[name]?.trim()) === "true";
  const cms = isCmsWriteEnabled();
  const anyAi = aiProviders.some((provider) => providerReady(provider, values));
  const gemini = providerReady("gemini", values);

  function evaluate(key: CapabilityKey, { flag, required = [], extra = [] }: { flag?: string; required?: string[]; extra?: Array<[boolean, string]> }): Capability {
    const missing = [...required.filter((name) => !present(name)), ...extra.filter(([ok]) => !ok).map(([, label]) => label)];
    const total = required.length + extra.length;
    // A feature behind a switch is off until enabled, then partial while anything is missing.
    // Without a switch it is off only when none of its requirements are present.
    const state: CapabilityState = flag
      ? !flagOn(flag) ? "off" : missing.length ? "partial" : "ready"
      : !missing.length ? "ready" : missing.length < total ? "partial" : "off";
    return { key, state, missing, ...(flag && !flagOn(flag) ? { flag } : {}) };
  }

  return [
    { key: "cms", state: cms ? "ready" : "off", missing: [], ...(cms ? {} : { flag: "CMS_WRITES_ENABLED" }) },
    evaluate("auth", { required: ["AUTH_SECRET", "AUTH_GITHUB_ID", "AUTH_GITHUB_SECRET", "ADMIN_GITHUB_ID"] }),
    evaluate("site", { required: ["SITE_URL", "NEXTAUTH_URL"] }),
    evaluate("ai", { extra: [[anyAi, AI_PROVIDER]] }),
    evaluate("documents", { flag: "DOCUMENT_GENERATION_ENABLED", extra: [[cms, "CMS_WRITES_ENABLED"], [anyAi, AI_PROVIDER]] }),
    evaluate("projects", { flag: "PROJECT_INTEGRATION_ENABLED", required: ["GITHUB_APP_ID", "GITHUB_APP_PRIVATE_KEY", "GITHUB_APP_WEBHOOK_SECRET"], extra: [[cms, "CMS_WRITES_ENABLED"], [anyAi, AI_PROVIDER]] }),
    evaluate("rag", { flag: "PROJECT_RAG_ENABLED", extra: [[flagOn("PROJECT_INTEGRATION_ENABLED"), "PROJECT_INTEGRATION_ENABLED"], [gemini, "GEMINI_API_KEYS"]] }),
    evaluate("chat", { flag: "CHAT_ENABLED", extra: [[cms, "CMS_WRITES_ENABLED"], [gemini, "GEMINI_API_KEYS"]] }),
    evaluate("contact", { flag: "CONTACT_DELIVERY_ENABLED", required: ["RESEND_API_KEY", "CONTACT_FROM_EMAIL", "CONTACT_TO_EMAIL", "TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"] }),
    evaluate("jobs", { flag: "JOB_SEARCH_ENABLED", extra: [[cms, "CMS_WRITES_ENABLED"], [anyAi, AI_PROVIDER], [present("RESEND_API_KEY"), "RESEND_API_KEY"], [present("APPLICATION_FROM_EMAIL") || present("CONTACT_FROM_EMAIL"), "APPLICATION_FROM_EMAIL"]] }),
    evaluate("gmail", { flag: "GMAIL_SYNC_ENABLED", required: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"], extra: [[Boolean(integrationKey()), "AUTH_SECRET"], [flagOn("JOB_SEARCH_ENABLED"), "JOB_SEARCH_ENABLED"]] }),
    evaluate("mcp", { flag: "MCP_ENABLED", extra: [[flagOn("JOB_SEARCH_ENABLED"), "JOB_SEARCH_ENABLED"]] }),
    evaluate("cron", { required: ["CRON_SECRET"] }),
  ];
}
