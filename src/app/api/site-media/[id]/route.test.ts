import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ findFirst: vi.fn(), png: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => ({ siteMedia: { findFirst: m.findFirst } }) }));
vi.mock("@/lib/site/media", () => ({ pngRendition: m.png }));

import { GET } from "./route";

const id = "6f9f1c5e-3c1a-4d7e-9a43-5c8f1f3a2b10";
const call = (path: string, mediaId = id) => GET(new Request(`http://localhost/api/site-media/${mediaId}${path}`), { params: Promise.resolve({ id: mediaId }) });

describe("site media route", () => {
  beforeEach(() => vi.resetAllMocks());

  it("serves only media referenced by the site settings", async () => {
    m.findFirst.mockResolvedValue(null);
    expect((await call("")).status).toBe(404);
    expect(m.findFirst.mock.calls[0]![0].where.OR).toHaveLength(3);
    expect((await call("", "not-a-uuid")).status).toBe(404);
    expect((await call("?format=gif")).status).toBe(404);
  });

  it("returns immutable images and sandboxes SVG documents", async () => {
    m.findFirst.mockResolvedValue({ mimeType: "image/svg+xml", bytes: Buffer.from("<svg/>") });
    const response = await call("");
    expect(response.headers.get("Content-Type")).toBe("image/svg+xml");
    expect(response.headers.get("Cache-Control")).toContain("immutable");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Content-Security-Policy")).toContain("sandbox");
    expect(await response.text()).toBe("<svg/>");
  });

  it("renders a PNG for email clients and reports an unavailable database", async () => {
    m.findFirst.mockResolvedValue({ mimeType: "image/webp", bytes: Buffer.from("webp") });
    m.png.mockResolvedValue(Buffer.from("png"));
    const response = await call("?format=png");
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("Content-Security-Policy")).toBeNull();
    m.findFirst.mockRejectedValue(new Error("down"));
    expect((await call("")).status).toBe(503);
  });
});
