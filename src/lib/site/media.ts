import "server-only";

import { createHash } from "node:crypto";
import sharp from "sharp";

export type SiteMediaKindName = "photo" | "hero" | "logo";
export type NormalizedSiteImage = { mimeType: "image/webp" | "image/svg+xml"; bytes: Buffer; width: number; height: number; hash: string };

export class SiteMediaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SiteMediaError";
  }
}

// Hosting platforms cap request bodies around 4.5 MB; the browser downsizes larger files first.
export const RASTER_INPUT_LIMIT = 4 * 1024 * 1024;
export const SVG_INPUT_LIMIT = 100 * 1024;
const TARGET_BYTES = 450 * 1024;

const presets: Record<SiteMediaKindName, { width: number; height: number; quality: number; minWidth: number; minHeight: number }> = {
  photo: { width: 1200, height: 1500, quality: 84, minWidth: 240, minHeight: 240 },
  hero: { width: 2400, height: 1600, quality: 80, minWidth: 960, minHeight: 360 },
  logo: { width: 512, height: 512, quality: 90, minWidth: 32, minHeight: 32 },
};

const hashOf = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

// Reject anything an SVG could use to run code or load remote content. The file is
// also served with a sandboxing CSP, so this is defense in depth, not the only guard.
const forbiddenSvg = [
  /<script\b/i,
  /<foreignObject\b/i,
  /<(iframe|embed|object|audio|video|link|meta|style)\b/i,
  /<!ENTITY/i,
  /<!DOCTYPE/i,
  /\son[a-z]+\s*=/i,
  /javascript:/i,
  /(?:xlink:)?href\s*=\s*["'](?!#)/i,
  /url\(\s*["']?(?!#)/i,
  /@import/i,
];

export function sanitizeSvg(text: string) {
  const source = stripXmlComments(text.replace(/^﻿/, "").replace(/<\?xml[^>]*\?>/i, "")).trim();
  if (!/^<svg\b/i.test(source) || !/<\/svg>$/i.test(source)) throw new SiteMediaError("Not an SVG document");
  if (forbiddenSvg.some((pattern) => pattern.test(source))) throw new SiteMediaError("Unsafe SVG content");
  return source;
}

// Comments go first, so the checks see exactly what is stored: text split by a comment
// cannot join into a forbidden tag afterwards. A single linear pass, without a regex
// that could backtrack on a crafted file.
function stripXmlComments(text: string) {
  let result = "";
  let position = 0;
  for (let start = text.indexOf("<!--"); start !== -1; start = text.indexOf("<!--", position)) {
    const end = text.indexOf("-->", start + 4);
    if (end === -1) throw new SiteMediaError("Not an SVG document");
    result += text.slice(position, start);
    position = end + 3;
  }
  result += text.slice(position);
  if (result.includes("<!--")) throw new SiteMediaError("Unsafe SVG content");
  return result;
}

async function normalizeSvg(file: Blob): Promise<NormalizedSiteImage> {
  if (file.size > SVG_INPUT_LIMIT) throw new SiteMediaError("SVG exceeds the size limit");
  const svg = sanitizeSvg(await file.text());
  const bytes = Buffer.from(svg, "utf8");
  // Rendering through librsvg proves the document is a valid image and yields its size.
  const metadata = await sharp(bytes, { limitInputPixels: 16_000_000 }).metadata().catch(() => null);
  if (!metadata || metadata.format !== "svg" || !metadata.width || !metadata.height) throw new SiteMediaError("Invalid SVG");
  const scale = Math.min(1, 8_000 / Math.max(metadata.width, metadata.height));
  return { mimeType: "image/svg+xml", bytes, width: Math.max(1, Math.round(metadata.width * scale)), height: Math.max(1, Math.round(metadata.height * scale)), hash: hashOf(bytes) };
}

async function normalizeRaster(kind: SiteMediaKindName, file: Blob): Promise<NormalizedSiteImage> {
  if (file.size > RASTER_INPUT_LIMIT) throw new SiteMediaError("Image exceeds the size limit");
  const input = Buffer.from(await file.arrayBuffer());
  const image = sharp(input, { limitInputPixels: 40_000_000, animated: false });
  const metadata = await image.metadata().catch(() => null);
  if (!metadata || !["png", "jpeg", "webp", "avif", "heif"].includes(metadata.format ?? "")) throw new SiteMediaError("Unsupported image format");
  const preset = presets[kind];
  const rotated = [5, 6, 7, 8].includes(metadata.orientation ?? 0);
  const width = (rotated ? metadata.height : metadata.width) ?? 0;
  const height = (rotated ? metadata.width : metadata.height) ?? 0;
  if (width < preset.minWidth || height < preset.minHeight) throw new SiteMediaError("Image is too small");
  // Metadata (EXIF, GPS) is dropped by default; rotate() applies the orientation first.
  const pipeline = sharp(input, { limitInputPixels: 40_000_000, animated: false }).rotate().resize(preset.width, preset.height, { fit: "inside", withoutEnlargement: true });
  let quality = preset.quality;
  let output = await pipeline.clone().webp({ quality, alphaQuality: 90 }).toBuffer({ resolveWithObject: true });
  while (output.data.length > TARGET_BYTES && quality > 50) {
    quality -= 8;
    output = await pipeline.clone().webp({ quality, alphaQuality: 85 }).toBuffer({ resolveWithObject: true });
  }
  if (output.data.length > 1_400_000) throw new SiteMediaError("Optimized image is still too large");
  return { mimeType: "image/webp", bytes: output.data, width: output.info.width, height: output.info.height, hash: hashOf(output.data) };
}

export async function normalizeSiteImage(kind: SiteMediaKindName, file: Blob): Promise<NormalizedSiteImage> {
  if (!file.size) throw new SiteMediaError("Empty file");
  const isSvg = file.type === "image/svg+xml" || (file instanceof File && file.name.toLowerCase().endsWith(".svg"));
  if (isSvg) {
    if (kind !== "logo") throw new SiteMediaError("SVG is only accepted for the logo");
    return normalizeSvg(file);
  }
  return normalizeRaster(kind, file);
}

// PNG rendition for email clients, which do not render WebP or SVG reliably.
export async function pngRendition(bytes: Uint8Array, maxSize = 256) {
  return sharp(Buffer.from(bytes), { limitInputPixels: 40_000_000 }).resize(maxSize, maxSize, { fit: "inside", withoutEnlargement: false }).png().toBuffer();
}

// Images for the sharing card, which has a dark background: a logo that is inverted in
// the dark theme is inverted here too, and the photo keeps the 4:5 frame of the cover.
export async function shareLogo(bytes: Uint8Array, invert: boolean) {
  const png = sharp(await pngRendition(bytes, 192));
  return `data:image/png;base64,${(await (invert ? png.negate({ alpha: false }) : png).png().toBuffer()).toString("base64")}`;
}

export async function sharePhoto(bytes: Uint8Array) {
  const jpeg = await sharp(Buffer.from(bytes), { limitInputPixels: 40_000_000 }).resize(640, 800, { fit: "cover" }).flatten({ background: "#262626" }).jpeg({ quality: 82 }).toBuffer();
  return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
}
