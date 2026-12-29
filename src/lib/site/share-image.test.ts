import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getSiteIdentity, getShareImageAssets } = vi.hoisted(() => ({ getSiteIdentity: vi.fn(), getShareImageAssets: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/data/site", () => ({ getSiteIdentity }));
vi.mock("@/data/share-image", () => ({ getShareImageAssets }));

import { shareLogo, sharePhoto } from "@/lib/site/media";
import { nameSize, renderShareImage, shareImageAlt } from "@/lib/site/share-image";
import { shareMetadata } from "@/lib/site/share-metadata";

const identity = { brandName: "Ana López", initials: "AL", fullName: "Ana María López García", title: "Ingeniera", heroEyebrow: "Portafolio", domain: "example.com" };
const solid = (color: string) => sharp({ create: { width: 300, height: 300, channels: 3, background: color } }).webp().toBuffer();
const pixels = async (uri: string) => sharp(Buffer.from(uri.split(",")[1]!, "base64")).stats();

beforeEach(() => {
  getSiteIdentity.mockResolvedValue(identity);
});
afterEach(() => vi.unstubAllEnvs());

describe("sharing card", () => {
  it("is a 1200×630 PNG with and without images", async () => {
    const image = await solid("#888888");
    for (const assets of [{ logo: null, photo: null }, { logo: await shareLogo(image, false), photo: await sharePhoto(image) }]) {
      getShareImageAssets.mockResolvedValue(assets);
      const response = await renderShareImage("es", "cv");
      const metadata = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
      expect(metadata).toMatchObject({ format: "png", width: 1200, height: 630 });
    }
  }, 20_000);

  it("shrinks the name until it fits next to the photo", () => {
    expect(nameSize("Ana López", false)).toBe(128);
    expect(nameSize("Ana María López García", false)).toBe(96);
    expect(nameSize("Ana María López García", true)).toBe(84);
    expect(nameSize("María de los Ángeles Fernández-Villaseñor Echeverría", true)).toBe(48);
  });

  it("inverts the logo only when the dark theme does", async () => {
    const dark = await solid("#000000");
    expect((await pixels(await shareLogo(dark, true))).channels[0]!.min).toBe(255);
    expect((await pixels(await shareLogo(dark, false))).channels[0]!.max).toBe(0);
  });

  it("describes itself with the data that exists", () => {
    expect(shareImageAlt({ fullName: "Ana", title: "" }, "Currículum")).toBe("Ana · Currículum");
  });
});

describe("sharing metadata", () => {
  const page = { path: "/es/cv", title: "Currículum de Ana", description: "Descripción" };

  it("gives each page its own preview", () => {
    vi.stubEnv("SITE_URL", "https://example.com");
    expect(shareMetadata("es", identity, page)).toEqual({
      openGraph: { type: "website", siteName: "Ana López", title: page.title, description: page.description, locale: "es_MX", url: "/es/cv" },
      twitter: { card: "summary_large_image", title: page.title, description: page.description },
    });
  });

  it("has no address until the site does", () => {
    vi.stubEnv("SITE_URL", "");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
    expect(shareMetadata("en", identity, page).openGraph).not.toHaveProperty("url");
  });
});
