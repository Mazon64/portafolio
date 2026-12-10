import "server-only";

import { z } from "zod";

import { cleanLine, decodeEntities, htmlToText, inferWorkMode, isoDate, type JobListing, type JobPortalName, type JobWorkModeName } from "./normalize";
import { safeFetch, safeFetchJson } from "./safe-fetch";

// Public job boards that publish their openings without credentials. Each adapter
// turns a board into JobListing values; nothing here writes to the database.

export const jobSourceKinds = ["greenhouse", "lever", "ashby", "feed"] as const;
export type JobSourceKindName = (typeof jobSourceKinds)[number];

const maxListings = 200;

export const sourceIdentifier: Record<JobSourceKindName, z.ZodType<string>> = {
  greenhouse: z.string().trim().regex(/^[A-Za-z0-9_-]{1,80}$/),
  lever: z.string().trim().regex(/^[A-Za-z0-9_-]{1,80}$/),
  ashby: z.string().trim().regex(/^[A-Za-z0-9._-]{1,120}$/),
  feed: z.url({ protocol: /^https$/ }).max(500),
};

// Board URLs people paste instead of the bare identifier.
export function identifierFromInput(kind: JobSourceKindName, input: string): string {
  const value = input.trim();
  if (kind === "feed") return value;
  try {
    const url = new URL(value);
    const segments = url.pathname.split("/").filter(Boolean);
    if (kind === "greenhouse") return url.searchParams.get("for") ?? segments.at(segments[0] === "embed" ? 1 : 0) ?? value;
    return segments[0] ?? value;
  } catch {
    return value;
  }
}

const greenhouseSchema = z.object({
  jobs: z.array(z.object({
    title: z.string(),
    absolute_url: z.string().nullish(),
    location: z.object({ name: z.string().nullish() }).nullish(),
    content: z.string().nullish(),
    updated_at: z.string().nullish(),
    first_published: z.string().nullish(),
    company_name: z.string().nullish(),
  }).loose()),
}).loose();

const leverSchema = z.array(z.object({
  text: z.string(),
  hostedUrl: z.string().nullish(),
  categories: z.object({ location: z.string().nullish(), commitment: z.string().nullish(), allLocations: z.array(z.string()).nullish() }).loose().nullish(),
  workplaceType: z.string().nullish(),
  descriptionPlain: z.string().nullish(),
  description: z.string().nullish(),
  lists: z.array(z.object({ text: z.string().nullish(), content: z.string().nullish() }).loose()).nullish(),
  additionalPlain: z.string().nullish(),
  createdAt: z.number().nullish(),
  salaryRange: z.object({ min: z.number().nullish(), max: z.number().nullish(), currency: z.string().nullish(), interval: z.string().nullish() }).loose().nullish(),
}).loose());

const ashbySchema = z.object({
  jobs: z.array(z.object({
    title: z.string(),
    location: z.string().nullish(),
    isRemote: z.boolean().nullish(),
    workplaceType: z.string().nullish(),
    descriptionPlain: z.string().nullish(),
    descriptionHtml: z.string().nullish(),
    publishedAt: z.string().nullish(),
    jobUrl: z.string().nullish(),
    isListed: z.boolean().nullish(),
    compensation: z.object({ compensationTierSummary: z.string().nullish() }).loose().nullish(),
  }).loose()),
}).loose();

const workplace = (value: string | null | undefined): JobWorkModeName | null => {
  const normalized = value?.toLowerCase().replace(/[^a-z]/g, "");
  if (normalized === "remote") return "remote";
  if (normalized === "hybrid") return "hybrid";
  if (normalized === "onsite" || normalized === "inperson") return "onsite";
  return null;
};

function listing(input: Omit<JobListing, "workMode"> & { workMode?: JobWorkModeName | null }): JobListing {
  return { ...input, workMode: input.workMode ?? inferWorkMode(input.title, input.location, input.description.slice(0, 2_000)) };
}

async function greenhouse(token: string, company: string): Promise<JobListing[]> {
  const data = greenhouseSchema.parse(await safeFetchJson(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs?content=true`, { maxBytes: 12_000_000 }));
  return data.jobs.slice(0, maxListings).map((job) => listing({
    url: job.absolute_url ?? null,
    portal: "greenhouse",
    company: cleanLine(job.company_name, 120) ?? company,
    title: cleanLine(job.title) ?? "",
    location: cleanLine(job.location?.name, 200),
    salaryText: null,
    description: htmlToText(job.content ?? ""),
    postedAt: isoDate(job.first_published ?? job.updated_at),
    deadlineAt: null,
  }));
}

async function lever(slug: string, company: string): Promise<JobListing[]> {
  const data = leverSchema.parse(await safeFetchJson(`https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`, { maxBytes: 12_000_000 }));
  return data.slice(0, maxListings).map((job) => {
    const sections = (job.lists ?? []).map((list) => `${list.text ?? ""}\n${htmlToText(list.content ?? "")}`.trim());
    const description = [job.descriptionPlain ?? htmlToText(job.description ?? ""), ...sections, job.additionalPlain ?? ""].filter(Boolean).join("\n\n");
    const salary = job.salaryRange && (job.salaryRange.min || job.salaryRange.max)
      ? `${job.salaryRange.currency ?? ""} ${[job.salaryRange.min, job.salaryRange.max].filter(Boolean).map((value) => value!.toLocaleString("en-US")).join(" – ")}${job.salaryRange.interval ? ` / ${job.salaryRange.interval}` : ""}`.trim()
      : null;
    return listing({
      url: job.hostedUrl ?? null,
      portal: "lever",
      company,
      title: cleanLine(job.text) ?? "",
      location: cleanLine(job.categories?.allLocations?.join(" · ") || job.categories?.location, 200),
      workMode: workplace(job.workplaceType),
      salaryText: cleanLine(salary, 120),
      description: description.slice(0, 60_000),
      postedAt: isoDate(job.createdAt),
      deadlineAt: null,
    });
  });
}

async function ashby(board: string, company: string): Promise<JobListing[]> {
  const data = ashbySchema.parse(await safeFetchJson(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board)}?includeCompensation=true`, { maxBytes: 12_000_000 }));
  return data.jobs.filter((job) => job.isListed !== false).slice(0, maxListings).map((job) => listing({
    url: job.jobUrl ?? null,
    portal: "ashby",
    company,
    title: cleanLine(job.title) ?? "",
    location: cleanLine(job.location, 200),
    workMode: job.isRemote ? "remote" : workplace(job.workplaceType),
    salaryText: cleanLine(job.compensation?.compensationTierSummary, 120),
    description: job.descriptionPlain?.slice(0, 60_000) ?? htmlToText(job.descriptionHtml ?? ""),
    postedAt: isoDate(job.publishedAt),
    deadlineAt: null,
  }));
}

// RSS 2.0, Atom and JSON Feed. Job alert feeds rarely carry a company field, so
// the source label stands in for it.
export function parseFeed(body: string, company: string, portal: JobPortalName = "other"): JobListing[] {
  const trimmed = body.trim();
  if (trimmed.startsWith("{")) {
    const feed = z.object({ items: z.array(z.object({
      title: z.string().nullish(), url: z.string().nullish(), content_html: z.string().nullish(), content_text: z.string().nullish(), summary: z.string().nullish(), date_published: z.string().nullish(),
    }).loose()) }).loose().parse(JSON.parse(trimmed));
    return feed.items.slice(0, maxListings).flatMap((item) => {
      const title = cleanLine(item.title);
      if (!title) return [];
      return [listing({ url: item.url ?? null, portal, company, title, location: null, salaryText: null, description: item.content_text ?? htmlToText(item.content_html ?? item.summary ?? ""), postedAt: isoDate(item.date_published), deadlineAt: null })];
    });
  }
  const tag = (block: string, name: string) => {
    const match = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"))?.[1];
    return match ? decodeEntities(match.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1")).trim() : null;
  };
  const entries = [...trimmed.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)].slice(0, maxListings);
  return entries.flatMap(([, , block]) => {
    const title = cleanLine(tag(block!, "title"));
    if (!title) return [];
    const link = tag(block!, "link") || block!.match(/<link[^>]+href=["']([^"']+)["']/i)?.[1] || null;
    const description = htmlToText(tag(block!, "description") ?? tag(block!, "content") ?? tag(block!, "summary") ?? "");
    return [listing({ url: link, portal, company, title, location: null, salaryText: null, description, postedAt: isoDate(tag(block!, "pubDate") ?? tag(block!, "updated") ?? tag(block!, "published")), deadlineAt: null })];
  });
}

async function feed(url: string, company: string): Promise<JobListing[]> {
  const response = await safeFetch(url, { accept: "application/rss+xml, application/atom+xml, application/feed+json, application/json, text/xml;q=0.9", maxBytes: 5_000_000 });
  return parseFeed(response.body.toString("utf8"), company);
}

export async function fetchSourceListings(kind: JobSourceKindName, identifier: string, label: string): Promise<JobListing[]> {
  const value = sourceIdentifier[kind].parse(identifier);
  const results = await (kind === "greenhouse" ? greenhouse(value, label) : kind === "lever" ? lever(value, label) : kind === "ashby" ? ashby(value, label) : feed(value, label));
  return results.filter((item) => item.title && item.description);
}
