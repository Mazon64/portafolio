import "server-only";

import { getSiteUrl } from "@/config/env";
import { aiProviders, providerReady } from "@/lib/ai/providers";
import { platformKeys, platformValues, type PlatformFlag, type PlatformKey } from "@/lib/platform/settings";

export type ModuleState = "ready" | "partial" | "off";
// Requirements are Settings fields (never their values); AI_PROVIDER stands for any
// one AI provider with its credentials.
export const AI_PROVIDER = "AI_PROVIDER";
export type Requirement = PlatformKey | typeof AI_PROVIDER;
export type ModuleStatus = { state: ModuleState; missing: Requirement[] };

// A module is off until its switch is on, then partial while anything it needs is missing.
export async function getModuleStatus(): Promise<Record<PlatformFlag, ModuleStatus>> {
  const values = await platformValues(platformKeys);
  const present = (key: PlatformKey) => Boolean(values[key]);
  const on = (key: PlatformFlag) => values[key] === "true";
  const anyAi = aiProviders.some((provider) => providerReady(provider, values));
  const gemini = providerReady("gemini", values);
  const fields = (...keys: PlatformKey[]) => keys.map((key): [boolean, Requirement] => [present(key), key]);
  const status = (key: PlatformFlag, requirements: Array<[boolean, Requirement]>): ModuleStatus => {
    const missing = requirements.filter(([ok]) => !ok).map(([, name]) => name);
    return { state: !on(key) ? "off" : missing.length ? "partial" : "ready", missing };
  };

  return {
    DOCUMENT_GENERATION_ENABLED: status("DOCUMENT_GENERATION_ENABLED", [[anyAi, AI_PROVIDER]]),
    JOB_SEARCH_ENABLED: status("JOB_SEARCH_ENABLED", [
      [anyAi, AI_PROVIDER],
      ...fields("RESEND_API_KEY"),
      [present("APPLICATION_FROM_EMAIL") || present("CONTACT_FROM_EMAIL"), "APPLICATION_FROM_EMAIL"],
    ]),
    GMAIL_SYNC_ENABLED: status("GMAIL_SYNC_ENABLED", [...fields("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"), [on("JOB_SEARCH_ENABLED"), "JOB_SEARCH_ENABLED"]]),
    MCP_ENABLED: status("MCP_ENABLED", [[on("JOB_SEARCH_ENABLED"), "JOB_SEARCH_ENABLED"]]),
    PROJECT_INTEGRATION_ENABLED: status("PROJECT_INTEGRATION_ENABLED", [...fields("GITHUB_APP_ID", "GITHUB_APP_PRIVATE_KEY", "GITHUB_APP_WEBHOOK_SECRET"), [anyAi, AI_PROVIDER]]),
    PROJECT_RAG_ENABLED: status("PROJECT_RAG_ENABLED", [[on("PROJECT_INTEGRATION_ENABLED"), "PROJECT_INTEGRATION_ENABLED"], [gemini, "GEMINI_API_KEYS"]]),
    CHAT_ENABLED: status("CHAT_ENABLED", [[gemini, "GEMINI_API_KEYS"]]),
    CONTACT_DELIVERY_ENABLED: status("CONTACT_DELIVERY_ENABLED", fields("RESEND_API_KEY", "CONTACT_FROM_EMAIL", "CONTACT_TO_EMAIL", "TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY")),
    EMAIL_ALERTS_ENABLED: status("EMAIL_ALERTS_ENABLED", fields("RESEND_API_KEY", "CONTACT_FROM_EMAIL", "CONTACT_TO_EMAIL")),
  };
}

// The few hosting basics the panel cannot set. Settings mentions them only when missing.
export type ServerBasic = "site" | "cron";
export function missingServerBasics(): ServerBasic[] {
  const missing: ServerBasic[] = [];
  if (!getSiteUrl()) missing.push("site");
  if (!process.env.CRON_SECRET?.trim()) missing.push("cron");
  return missing;
}
