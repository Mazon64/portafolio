import { pruneNotifications } from "@/data/notifications";
import { sendDailyDigest } from "@/lib/notifications/digest";
import { validBearer } from "@/lib/projects/http";

export const runtime = "nodejs";
export const maxDuration = 60;

// Daily summary for the owner, after the job search run, and cleanup of the email
// history. It only ever writes to the owner's own address.
export async function GET(request: Request) {
  if (!validBearer(request.headers.get("authorization"), process.env.CRON_SECRET)) return new Response(null, { status: 401 });
  try {
    const digest = await sendDailyDigest();
    const pruned = digest.status === "disabled" || digest.status === "unavailable" ? 0 : await pruneNotifications();
    return Response.json({ digest, pruned }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Notifications cron failed", error instanceof Error ? error.name : "unknown");
    return Response.json({ status: "unavailable" }, { status: 503 });
  }
}
