import { createHash } from "node:crypto";

// Shared vocabulary of the job search module, independent of Prisma so it can be
// used by parsers, tests and client components alike.
export const jobPortals = ["linkedin", "indeed", "computrabajo", "greenhouse", "lever", "ashby", "instagram", "social", "referral", "company", "other"] as const;
export type JobPortalName = (typeof jobPortals)[number];

export const jobWorkModes = ["any", "remote", "hybrid", "onsite"] as const;
export type JobWorkModeName = (typeof jobWorkModes)[number];

// A posting as discovered, before it is stored or scored.
export type JobListing = {
  url: string | null;
  portal: JobPortalName;
  company: string;
  title: string;
  location: string | null;
  workMode: JobWorkModeName;
  salaryText: string | null;
  description: string;
  postedAt: string | null;
  deadlineAt: string | null;
};

const portalHosts: Array<[RegExp, JobPortalName]> = [
  [/(^|\.)linkedin\.com$/, "linkedin"],
  [/(^|\.)indeed\.[a-z.]+$/, "indeed"],
  [/(^|\.)computrabajo\.[a-z.]+$/, "computrabajo"],
  [/(^|\.)greenhouse\.io$/, "greenhouse"],
  [/(^|\.)lever\.co$/, "lever"],
  [/(^|\.)ashbyhq\.com$/, "ashby"],
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)(facebook|x|twitter|threads|tiktok)\.(com|net)$/, "social"],
];

export function portalFromUrl(value: string | null | undefined): JobPortalName {
  if (!value) return "other";
  try {
    const host = new URL(value).hostname.toLowerCase();
    return portalHosts.find(([pattern]) => pattern.test(host))?.[1] ?? "company";
  } catch {
    return "other";
  }
}

// Tracking parameters never identify a posting; dropping them makes duplicates match.
const trackingParameter = /^(utm_|ref|refid|trk|tracking|source|src|gh_src|lever-source|from|fbclid|gclid|mc_)/i;

export function normalizeJobUrl(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    url.protocol = "https:";
    url.hash = "";
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
    for (const key of [...url.searchParams.keys()]) if (trackingParameter.test(key)) url.searchParams.delete(key);
    url.searchParams.sort();
    // LinkedIn postings share one canonical path per job id.
    const linkedin = url.hostname.endsWith("linkedin.com") ? url.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)/) : null;
    if (linkedin) return `https://linkedin.com/jobs/view/${linkedin[1]}`;
    const path = url.pathname.replace(/\/+$/, "") || "/";
    return `${url.origin}${path}${url.search}`;
  } catch {
    return null;
  }
}

const simplify = (value: string | null | undefined) =>
  (value ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// The URL identifies a posting when there is one; otherwise company, title and
// location do (pasted text, screenshots, messages).
export function jobDedupeKey(listing: Pick<JobListing, "url" | "company" | "title" | "location">): string {
  const url = listing.url ? normalizeJobUrl(listing.url) : null;
  const basis = url ? `url:${url}` : `text:${simplify(listing.company)}|${simplify(listing.title)}|${simplify(listing.location)}`;
  return createHash("sha256").update(basis).digest("hex").slice(0, 40);
}

export function inferWorkMode(...texts: Array<string | null | undefined>): JobWorkModeName {
  const text = simplify(texts.join(" "));
  if (/\b(hybrid|hibrido|hibrida|semi presencial)\b/.test(text)) return "hybrid";
  if (/\b(remote|remoto|remota|teletrabajo|home office|work from home|anywhere)\b/.test(text)) return "remote";
  if (/\b(on site|onsite|presencial|in office|en oficina)\b/.test(text)) return "onsite";
  return "any";
}

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };

export function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&([a-z]+);/gi, (match, name: string) => entities[name.toLowerCase()] ?? match);
}

// Plain text from posting HTML: block elements become line breaks, everything else
// is dropped. The result is stored and shown as text, never rendered as HTML.
export function htmlToText(html: string, maxLength = 60_000): string {
  const decoded = /&lt;\w/.test(html) ? decodeEntities(html) : html;
  return decodeEntities(
    decoded
      .replace(/<(script|style|noscript|template)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<li[^>]*>/gi, "\n• ")
      .replace(/<(br|\/p|\/div|\/h[1-6]|\/li|\/ul|\/ol|\/tr|\/section)[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, maxLength);
}

export function cleanLine(value: unknown, maxLength = 200): string | null {
  if (typeof value !== "string") return null;
  const text = decodeEntities(value).replace(/\s+/g, " ").trim();
  return text ? text.slice(0, maxLength) : null;
}

export function isoDate(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
