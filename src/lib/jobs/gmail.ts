import "server-only";

import { z } from "zod";

import { platformValues } from "@/lib/platform/settings";

// Read-only Gmail access with the owner's own Google OAuth client. Only message
// metadata (sender, subject, date) and Gmail's snippet are read.

export const gmailScope = "https://www.googleapis.com/auth/gmail.readonly";

export class GmailAuthError extends Error {
  constructor(message = "Gmail authorization failed") {
    super(message);
    this.name = "GmailAuthError";
  }
}

async function client() {
  const values = await platformValues(["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]);
  const id = values.GOOGLE_CLIENT_ID;
  const secret = values.GOOGLE_CLIENT_SECRET;
  if (!id || !secret) throw new GmailAuthError("Google OAuth client is not configured");
  return { id, secret };
}

export async function gmailAuthorizationUrl(state: string, redirectUri: string) {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: (await client()).id,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: `openid email ${gmailScope}`,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  }).toString();
  return url.href;
}

const tokenSchema = z.object({ access_token: z.string(), refresh_token: z.string().optional(), scope: z.string().default(""), expires_in: z.number().optional() });

async function tokenRequest(body: Record<string, string>) {
  const { id, secret } = await client();
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: id, client_secret: secret, ...body }),
    signal: AbortSignal.timeout(15_000),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok) throw new GmailAuthError(typeof json?.error === "string" ? json.error : `token ${response.status}`);
  return tokenSchema.parse(json);
}

export async function exchangeGmailCode(code: string, redirectUri: string) {
  const token = await tokenRequest({ code, redirect_uri: redirectUri, grant_type: "authorization_code" });
  if (!token.refresh_token) throw new GmailAuthError("No refresh token was returned");
  if (!token.scope.split(" ").includes(gmailScope)) throw new GmailAuthError("Gmail permission was not granted");
  const email = (await gmailGet<{ emailAddress: string }>(token.access_token, "profile")).emailAddress;
  return { refreshToken: token.refresh_token, scope: token.scope, email };
}

export async function gmailAccessToken(refreshToken: string) {
  return (await tokenRequest({ refresh_token: refreshToken, grant_type: "refresh_token" })).access_token;
}

export async function revokeGmailToken(token: string) {
  await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: "POST", signal: AbortSignal.timeout(10_000) }).catch(() => undefined);
}

async function gmailGet<T>(accessToken: string, path: string, search?: URLSearchParams): Promise<T> {
  const url = new URL(`https://gmail.googleapis.com/gmail/v1/users/me/${path}`);
  if (search) url.search = search.toString();
  const response = await fetch(url, { headers: { authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15_000) });
  if (response.status === 401 || response.status === 403) throw new GmailAuthError(`gmail ${response.status}`);
  if (!response.ok) throw new Error(`Gmail request failed with ${response.status}`);
  return (await response.json()) as T;
}

export const jobSenderDomains = [
  "linkedin.com", "indeed.com", "computrabajo.com", "greenhouse.io", "lever.co", "ashbyhq.com", "workable.com",
  "smartrecruiters.com", "myworkday.com", "occ.com.mx", "bumeran.com", "glassdoor.com", "getonbrd.com", "hirist.com", "teamtailor.com", "recruitee.com",
];
const subjectTerms = ["postulación", "postulacion", "candidatura", "vacante", "entrevista", "application", "interview", "offer", "oferta"];

// Gmail search: job sites, the contacts and companies of active applications,
// and application-related subjects, received after the last sync.
export function gmailQuery(after: Date, contacts: string[]) {
  const senders = [...jobSenderDomains, ...contacts].map((value) => `from:${value.replace(/[\s{}()"]/g, "")}`).join(" ");
  const subjects = subjectTerms.map((term) => `subject:${term}`).join(" ");
  return `({${senders}} OR {${subjects}}) after:${Math.floor(after.getTime() / 1000)} -in:chats`;
}

export type GmailMessage = { id: string; threadId: string; from: string; subject: string; snippet: string; receivedAt: Date };

type ListResponse = { messages?: Array<{ id: string; threadId: string }>; nextPageToken?: string };
type MessageResponse = { id: string; threadId: string; snippet?: string; internalDate?: string; payload?: { headers?: Array<{ name: string; value: string }> } };

export async function listGmailMessages(accessToken: string, query: string, limit = 60): Promise<GmailMessage[]> {
  const ids: Array<{ id: string; threadId: string }> = [];
  let pageToken: string | undefined;
  do {
    const page = await gmailGet<ListResponse>(accessToken, "messages", new URLSearchParams({ q: query, maxResults: "50", ...(pageToken ? { pageToken } : {}) }));
    ids.push(...(page.messages ?? []));
    pageToken = page.nextPageToken;
  } while (pageToken && ids.length < limit);
  const messages: GmailMessage[] = [];
  for (const item of ids.slice(0, limit)) {
    const search = new URLSearchParams({ format: "metadata" });
    ["From", "Subject", "Date"].forEach((header) => search.append("metadataHeaders", header));
    const message = await gmailGet<MessageResponse>(accessToken, `messages/${encodeURIComponent(item.id)}`, search);
    const header = (name: string) => message.payload?.headers?.find((entry) => entry.name.toLowerCase() === name.toLowerCase())?.value ?? "";
    messages.push({
      id: message.id,
      threadId: message.threadId,
      from: header("From").slice(0, 300),
      subject: header("Subject").slice(0, 300),
      snippet: (message.snippet ?? "").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").slice(0, 1000),
      receivedAt: message.internalDate ? new Date(Number(message.internalDate)) : new Date(),
    });
  }
  return messages;
}
