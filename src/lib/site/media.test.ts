import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { normalizeSiteImage, pngRendition, sanitizeSvg, SiteMediaError } from "./media";

const logo = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" fill="#111"/><use href="#a"/></svg>';

async function png(width: number, height: number) {
  return sharp({ create: { width, height, channels: 3, background: "#336699" } }).png().toBuffer();
}

describe("site media normalization", () => {
  it("accepts a self-contained SVG and strips the XML prolog and comments", () => {
    expect(sanitizeSvg(`<?xml version="1.0"?><!-- logo -->${logo}`)).toBe(logo);
  });

  it.each([
    '<svg><script>alert(1)</script></svg>',
    '<svg onload="alert(1)"></svg>',
    '<svg><image href="https://tracker.example/pixel.png"/></svg>',
    '<svg><foreignObject><div/></foreignObject></svg>',
    '<!DOCTYPE svg [<!ENTITY x "y">]><svg></svg>',
    '<svg><rect style="fill:url(https://example.com/x)"/></svg>',
    '<html><svg></svg></html>',
    '<svg><scr<!-- x -->ipt>alert(1)</scr<!-- x -->ipt></svg>',
    '<svg><!<!-- x -->-- a --></svg>',
    '<svg><!-- unclosed </svg>',
  ])("rejects unsafe or foreign markup: %s", (source) => {
    expect(() => sanitizeSvg(source)).toThrow(SiteMediaError);
  });

  it("converts rasters to bounded WebP without enlarging them", async () => {
    const result = await normalizeSiteImage("photo", new Blob([new Uint8Array(await png(800, 1000))], { type: "image/png" }));
    expect(result.mimeType).toBe("image/webp");
    expect([result.width, result.height]).toEqual([800, 1000]);
    expect((await sharp(result.bytes).metadata()).format).toBe("webp");
    expect(result.hash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("enforces per-kind minimum sizes and SVG only for logos", async () => {
    const small = new Blob([new Uint8Array(await png(400, 300))], { type: "image/png" });
    await expect(normalizeSiteImage("hero", small)).rejects.toThrow("Image is too small");
    const svg = new File([logo], "logo.svg", { type: "image/svg+xml" });
    await expect(normalizeSiteImage("photo", svg)).rejects.toThrow("SVG is only accepted for the logo");
    const normalized = await normalizeSiteImage("logo", svg);
    expect(normalized).toMatchObject({ mimeType: "image/svg+xml", width: 64, height: 64 });
    expect((await sharp(await pngRendition(normalized.bytes, 128)).metadata()).format).toBe("png");
  });

  it("rejects files that are not images", async () => {
    await expect(normalizeSiteImage("photo", new Blob(["hello"], { type: "image/png" }))).rejects.toThrow("Unsupported image format");
    await expect(normalizeSiteImage("photo", new Blob([]))).rejects.toThrow("Empty file");
  });
});
