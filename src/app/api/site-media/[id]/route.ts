import { z } from "zod";

import { getPrisma } from "@/lib/prisma";
import { pngRendition } from "@/lib/site/media";

export const runtime = "nodejs";

const notFound = () => new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=60" } });

// Public images chosen in Appearance. Each upload gets a new id, so responses are immutable.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return notFound();
  const format = new URL(request.url).searchParams.get("format");
  if (format !== null && format !== "png") return notFound();
  try {
    const media = await getPrisma().siteMedia.findFirst({
      where: { id, OR: [{ photoFor: { some: {} } }, { heroFor: { some: {} } }, { logoFor: { some: {} } }] },
      select: { mimeType: true, bytes: true },
    });
    if (!media) return notFound();
    const headers: Record<string, string> = {
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    };
    if (format === "png") {
      return new Response(new Uint8Array(await pngRendition(media.bytes)), { headers: { ...headers, "Content-Type": "image/png" } });
    }
    if (media.mimeType === "image/svg+xml") {
      // Opened directly, an SVG is a document: forbid scripts, network and embedding.
      headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'; sandbox";
    }
    return new Response(new Uint8Array(media.bytes), { headers: { ...headers, "Content-Type": media.mimeType } });
  } catch {
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
