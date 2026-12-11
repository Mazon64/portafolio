import "server-only";

import { isCmsWriteEnabled } from "@/config/env";
import { anyAiProviderConfigured } from "@/lib/ai/providers";

import { platformFlag, platformValues } from "./settings";

// Module switches live in Settings. Every module that writes also requires CMS writes,
// which Preview never has, whatever the shared database says.

export async function isDocumentGenerationEnabled(): Promise<boolean> {
  return isCmsWriteEnabled() && (await platformFlag("DOCUMENT_GENERATION_ENABLED")) && (await anyAiProviderConfigured());
}

// Job search: the admin module, the private CV links and the scheduled discovery.
export async function isJobSearchEnabled(): Promise<boolean> {
  return isCmsWriteEnabled() && (await platformFlag("JOB_SEARCH_ENABLED"));
}

// Read-only Gmail connection for application follow-up.
export async function isGmailSyncEnabled(): Promise<boolean> {
  if (!(await isJobSearchEnabled()) || !(await platformFlag("GMAIL_SYNC_ENABLED"))) return false;
  const google = await platformValues(["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]);
  return Boolean(google.GOOGLE_CLIENT_ID && google.GOOGLE_CLIENT_SECRET);
}

// MCP endpoint for Claude and Codex, authenticated with personal access tokens.
export async function isMcpEnabled(): Promise<boolean> {
  return (await isJobSearchEnabled()) && (await platformFlag("MCP_ENABLED"));
}

export type ContactConfiguration = { apiKey: string; from: string; to: string; turnstileSiteKey: string; turnstileSecretKey: string };

// Contact form delivery: Resend plus Turnstile, never from Preview.
export async function contactConfiguration(): Promise<ContactConfiguration | null> {
  if (process.env.VERCEL_ENV?.trim() === "preview" || !(await platformFlag("CONTACT_DELIVERY_ENABLED"))) return null;
  const values = await platformValues(["RESEND_API_KEY", "CONTACT_FROM_EMAIL", "CONTACT_TO_EMAIL", "TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"]);
  const configuration = {
    apiKey: values.RESEND_API_KEY,
    from: values.CONTACT_FROM_EMAIL,
    to: values.CONTACT_TO_EMAIL,
    turnstileSiteKey: values.TURNSTILE_SITE_KEY,
    turnstileSecretKey: values.TURNSTILE_SECRET_KEY,
  };
  return Object.values(configuration).every(Boolean) ? (configuration as ContactConfiguration) : null;
}

export type AlertMailer = { apiKey: string; from: string; to: string };

// Email alerts for the owner: the contact sender writes to the owner's address.
// Preview shares the database but never sends.
export async function alertMailer(): Promise<AlertMailer | null> {
  if (process.env.VERCEL_ENV?.trim() === "preview" || !(await platformFlag("EMAIL_ALERTS_ENABLED"))) return null;
  const values = await platformValues(["RESEND_API_KEY", "CONTACT_FROM_EMAIL", "CONTACT_TO_EMAIL"]);
  if (!values.RESEND_API_KEY || !values.CONTACT_FROM_EMAIL || !values.CONTACT_TO_EMAIL) return null;
  return { apiKey: values.RESEND_API_KEY, from: values.CONTACT_FROM_EMAIL, to: values.CONTACT_TO_EMAIL };
}

// A test from Settings writes to the owner from either sender, even before alerts
// are switched on, so each address can be checked first.
export async function testMailer(sender: "alerts" | "applications"): Promise<AlertMailer | null> {
  if (process.env.VERCEL_ENV?.trim() === "preview") return null;
  const values = await platformValues(["RESEND_API_KEY", "CONTACT_FROM_EMAIL", "CONTACT_TO_EMAIL", "APPLICATION_FROM_EMAIL"]);
  const from = sender === "applications" ? values.APPLICATION_FROM_EMAIL || values.CONTACT_FROM_EMAIL : values.CONTACT_FROM_EMAIL;
  return values.RESEND_API_KEY && from && values.CONTACT_TO_EMAIL ? { apiKey: values.RESEND_API_KEY, from, to: values.CONTACT_TO_EMAIL } : null;
}

// Delivery events from Resend for application emails and alerts.
export async function resendWebhook(): Promise<{ apiKey: string; secret: string } | null> {
  if (process.env.VERCEL_ENV?.trim() === "preview") return null;
  const values = await platformValues(["RESEND_API_KEY", "RESEND_WEBHOOK_SECRET"]);
  return values.RESEND_API_KEY && values.RESEND_WEBHOOK_SECRET ? { apiKey: values.RESEND_API_KEY, secret: values.RESEND_WEBHOOK_SECRET } : null;
}

// Sender for application emails; falls back to the contact sender.
export async function applicationSender(): Promise<{ apiKey: string; from: string } | null> {
  const values = await platformValues(["RESEND_API_KEY", "APPLICATION_FROM_EMAIL", "CONTACT_FROM_EMAIL"]);
  const from = values.APPLICATION_FROM_EMAIL || values.CONTACT_FROM_EMAIL;
  return values.RESEND_API_KEY && from ? { apiKey: values.RESEND_API_KEY, from } : null;
}
