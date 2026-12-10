import { cleanLine, decodeEntities, htmlToText, inferWorkMode, isoDate, portalFromUrl, type JobListing } from "./normalize";

// Most job boards (LinkedIn, Indeed, Computrabajo and the ATS providers) publish
// schema.org JobPosting data so search engines can index the offer. Reading it is
// deterministic and needs no AI.

type Json = Record<string, unknown>;
const asObject = (value: unknown): Json | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : null);
const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);

function typeMatches(node: Json, type: string) {
  return asArray(node["@type"]).some((value) => typeof value === "string" && value.toLowerCase() === type.toLowerCase());
}

function* nodes(value: unknown): Generator<Json> {
  for (const item of asArray(value)) {
    const node = asObject(item);
    if (!node) continue;
    yield node;
    if (node["@graph"]) yield* nodes(node["@graph"]);
  }
}

export function jsonLdBlocks(html: string): unknown[] {
  const blocks: unknown[] = [];
  for (const match of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      blocks.push(JSON.parse(match[1]!.trim()));
    } catch {
      // Malformed blocks are common; skip them.
    }
  }
  return blocks;
}

function placeText(value: unknown): string | null {
  const parts: string[] = [];
  for (const item of asArray(value)) {
    const place = asObject(item);
    const address = asObject(place?.address) ?? place;
    if (!address) {
      if (typeof item === "string") parts.push(item);
      continue;
    }
    const country = asObject(address.addressCountry)?.name ?? address.addressCountry;
    const line = [address.addressLocality, address.addressRegion, country].map((part) => cleanLine(part, 80)).filter(Boolean).join(", ");
    if (line) parts.push(line);
  }
  return cleanLine([...new Set(parts)].join(" · "), 200);
}

function salaryText(value: unknown): string | null {
  const salary = asObject(value);
  if (!salary) return cleanLine(value, 120);
  const amount = asObject(salary.value);
  const currency = cleanLine(salary.currency ?? amount?.currency, 8) ?? "";
  const unit = cleanLine(amount?.unitText ?? salary.unitText, 20)?.toLowerCase() ?? "";
  const min = amount?.minValue ?? amount?.value ?? salary.minValue;
  const max = amount?.maxValue ?? salary.maxValue;
  const format = (number: unknown) => (typeof number === "number" || (typeof number === "string" && number.trim()) ? Number(number).toLocaleString("en-US") : null);
  const range = [format(min), format(max)].filter(Boolean).join(" – ");
  return range ? cleanLine(`${currency} ${range}${unit ? ` / ${unit}` : ""}`.trim(), 120) : null;
}

export function jobPostingFromJsonLd(html: string, pageUrl: string): JobListing | null {
  for (const block of jsonLdBlocks(html)) {
    for (const node of nodes(block)) {
      if (!typeMatches(node, "JobPosting")) continue;
      const title = cleanLine(node.title ?? node.name, 200);
      const description = typeof node.description === "string" ? htmlToText(node.description) : "";
      if (!title || !description) continue;
      const organization = asObject(node.hiringOrganization);
      const company = cleanLine(organization?.name ?? node.hiringOrganization, 120) ?? "";
      const location = placeText(node.jobLocation) ?? cleanLine(node.applicantLocationRequirements && asObject(node.applicantLocationRequirements)?.name, 120);
      const remote = asArray(node.jobLocationType).some((value) => String(value).toUpperCase() === "TELECOMMUTE");
      const url = typeof node.url === "string" && /^https?:\/\//.test(node.url) ? node.url : pageUrl;
      return {
        url,
        portal: portalFromUrl(pageUrl),
        company,
        title,
        location,
        workMode: remote ? "remote" : inferWorkMode(title, location, description.slice(0, 2_000)),
        salaryText: salaryText(node.baseSalary ?? node.estimatedSalary),
        description,
        postedAt: isoDate(node.datePosted),
        deadlineAt: isoDate(node.validThrough),
      };
    }
  }
  return null;
}

// Title and description meta tags: enough context when a page has no JobPosting
// data, so the AI extraction has something to work with.
export function pageSummary(html: string): { title: string | null; description: string | null; text: string } {
  const meta = (name: string) => {
    const pattern = new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*>`, "i");
    const tag = html.match(pattern)?.[0];
    const content = tag?.match(/content=["']([^"']*)["']/i)?.[1];
    return content ? cleanLine(decodeEntities(content), 500) : null;
  };
  const title = meta("og:title") ?? cleanLine(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1], 200);
  const body = html.match(/<main[\s\S]*?<\/main>/i)?.[0] ?? html.match(/<body[\s\S]*?<\/body>/i)?.[0] ?? html;
  return { title, description: meta("og:description") ?? meta("description"), text: htmlToText(body, 30_000) };
}
