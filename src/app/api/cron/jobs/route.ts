import { isGmailSyncEnabled, isJobSearchEnabled } from "@/lib/platform/features";
import { pruneShareLinks } from "@/data/jobs";
import { runDiscovery } from "@/lib/jobs/discovery";
import { syncMailbox } from "@/lib/jobs/mailbox";
import { validBearer } from "@/lib/projects/http";

export const runtime = "nodejs";
export const maxDuration = 300;

// Daily job search run: read the sources, score new postings, check Gmail and
// prune long-expired private links. Nothing is ever sent from here.
export async function GET(request: Request) {
  if (!(await isJobSearchEnabled())) return Response.json({ status: "disabled" }, { status: 503 });
  if (!validBearer(request.headers.get("authorization"), process.env.CRON_SECRET)) return new Response(null, { status: 401 });
  try {
    const discovery = await runDiscovery({ scoreLimit: 20 });
    const mail = (await isGmailSyncEnabled()) ? await syncMailbox() : null;
    const prunedLinks = await pruneShareLinks();
    return Response.json({
      sources: discovery.sources.map(({ label, inserted, error }) => ({ label, inserted, failed: Boolean(error) })),
      scored: discovery.scored,
      mail: mail && { status: mail.status, fetched: mail.fetched },
      prunedLinks,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Job search cron failed", error);
    return Response.json({ status: "unavailable" }, { status: 503 });
  }
}
