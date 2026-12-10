import { timingSafeEqual } from "node:crypto";

import { cookies } from "next/headers";

import { getSiteUrl } from "@/config/env";
import { isGmailSyncEnabled } from "@/lib/platform/features";
import { getAdminIdentity } from "@/lib/auth/authorization";
import { exchangeGmailCode } from "@/lib/jobs/gmail";
import { saveMailbox, syncMailbox } from "@/lib/jobs/mailbox";
import { redirectUri, stateCookie } from "../oauth";

export const runtime = "nodejs";
export const maxDuration = 120;

function same(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function GET(request: Request) {
  if (!(await getAdminIdentity())) return new Response(null, { status: 401 });
  if (!(await isGmailSyncEnabled())) return new Response(null, { status: 404 });
  const url = new URL(request.url);
  const jar = await cookies();
  const expected = jar.get(stateCookie)?.value ?? "";
  jar.delete({ name: stateCookie, path: "/api/integrations/google" });
  const state = url.searchParams.get("state") ?? "";
  const locale = expected.startsWith("en.") ? "en" : "es";
  const back = (result: string) => Response.redirect(new URL(`/admin/${locale}/jobs/inbox?gmail=${result}`, getSiteUrl() ?? url).href, 302);
  const code = url.searchParams.get("code");
  if (!expected || !same(state, expected) || !code) return back("error");
  try {
    const connection = await exchangeGmailCode(code, redirectUri(request));
    await saveMailbox(connection);
    await syncMailbox().catch((error) => console.error("Initial Gmail sync failed", error));
    return back("connected");
  } catch (error) {
    console.error("Gmail connection failed", error instanceof Error ? error.message : error);
    return back("error");
  }
}
