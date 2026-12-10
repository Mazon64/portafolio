import { getPrisma } from "@/lib/prisma";
import { projectIntegrationEnabled } from "@/lib/projects/configuration";
import { validBearer } from "@/lib/projects/http";
import { reconcileProjectQueue } from "@/lib/projects/sync";
import { reconcilePrivateEvidence } from "@/data/admin/project-repositories";

export const runtime = "nodejs";
export const maxDuration = 300;
export async function GET(request: Request) {
  if (!(await projectIntegrationEnabled())) return Response.json({ status: "disabled" }, { status: 503 });
  if (!validBearer(request.headers.get("authorization"), process.env.CRON_SECRET)) return new Response(null, { status: 401 });
  try {
    await getPrisma().projectQueryQuota.deleteMany({ where: { expiresAt: { lt: new Date() } } });
    await getPrisma().projectSyncJob.deleteMany({ where: {
      status: { in: ["SUCCEEDED", "SUPERSEDED", "UNCHANGED"] }, finishedAt: { lt: new Date(Date.now() - 30 * 86400_000) },
    } });
    const [publicResult, privateResult] = await Promise.all([reconcileProjectQueue(), reconcilePrivateEvidence()]);
    return Response.json({ ...publicResult, private: privateResult }, { headers: { "Cache-Control": "no-store" } });
  } catch { return Response.json({ status: "unavailable" }, { status: 503 }); }
}
