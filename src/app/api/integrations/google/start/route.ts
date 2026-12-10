import { randomBytes } from "node:crypto";

import { cookies } from "next/headers";

import { isGmailSyncEnabled } from "@/lib/platform/features";
import { hasLocale } from "@/i18n/config";
import { getAdminIdentity } from "@/lib/auth/authorization";
import { gmailAuthorizationUrl } from "@/lib/jobs/gmail";
import { redirectUri, stateCookie } from "../oauth";

export const runtime = "nodejs";

// Starts the read-only Gmail connection. Separate from the admin sign-in.
export async function GET(request: Request) {
  if (!(await getAdminIdentity())) return new Response(null, { status: 401 });
  if (!(await isGmailSyncEnabled())) return new Response(null, { status: 404 });
  const lang = new URL(request.url).searchParams.get("lang");
  const locale = lang && hasLocale(lang) ? lang : "es";
  const state = `${locale}.${randomBytes(24).toString("base64url")}`;
  (await cookies()).set(stateCookie, state, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/integrations/google", maxAge: 600 });
  return Response.redirect(await gmailAuthorizationUrl(state, redirectUri(request)), 302);
}
