import { z } from "zod";

import { getAttachment } from "@/data/assistant";
import { getAdminIdentity } from "@/lib/auth/authorization";

export const runtime = "nodejs";

// Screenshots attached in the job assistant; visible to the administrator only.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new Response(null, { status: 404 });
  if (!(await getAdminIdentity())) return new Response(null, { status: 401 });
  const attachment = await getAttachment(id);
  if (!attachment) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(attachment.bytes), {
    headers: { "content-type": attachment.mimeType, "cache-control": "private, max-age=86400, immutable", etag: `"${attachment.hash}"`, "x-content-type-options": "nosniff" },
  });
}
