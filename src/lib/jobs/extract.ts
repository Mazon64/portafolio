import "server-only";

import { generateStructured, type StructuredImage } from "@/lib/ai/structured";
import { jobPostingFromJsonLd, pageSummary } from "./jsonld";
import { isoDate, normalizeJobUrl, portalFromUrl, type JobListing } from "./normalize";
import { FetchFailedError, safeFetch, UnsafeUrlError } from "./safe-fetch";
import { extractedPostingResponseSchema, extractedPostingSchema, extractionInstruction, type ExtractedPosting, type JobRequirement } from "./schemas";

export type ImportedPosting = {
  listing: JobListing;
  requirements: JobRequirement[];
  contact: { name: string | null; email: string | null; handle: string | null };
  channel: ExtractedPosting["channel"] | null;
  // jsonld: read from the page's structured data; ai: extracted by the jobs task.
  method: "jsonld" | "ai";
  model: string | null;
};

// The portal refused the download (login walls, bot protection) or the URL is
// not public. The admin then asks for the posting text instead.
export class PostingUnavailableError extends Error {
  constructor(readonly reason: "blocked" | "unsafe" | "empty") {
    super(`Posting unavailable: ${reason}`);
    this.name = "PostingUnavailableError";
  }
}

function fromExtraction(extracted: ExtractedPosting, url: string | null): JobListing {
  return {
    url,
    portal: url ? portalFromUrl(url) === "company" && extracted.portal !== "other" ? extracted.portal : portalFromUrl(url) : extracted.portal,
    company: extracted.company,
    title: extracted.title,
    location: extracted.location,
    workMode: extracted.workMode,
    salaryText: extracted.salaryText,
    description: extracted.description,
    postedAt: null,
    deadlineAt: isoDate(extracted.deadline),
  };
}

// AI extraction from text, screenshots or both.
export async function extractPosting(input: { text?: string; url?: string | null; images?: StructuredImage[]; locale: "es" | "en"; context?: string }): Promise<ImportedPosting> {
  const generated = await generateStructured({
    domain: "jobs",
    instruction: extractionInstruction(input.locale),
    source: { url: input.url ?? null, text: input.text?.slice(0, 40_000) ?? "", context: input.context ?? null, today: new Date().toISOString().slice(0, 10) },
    images: input.images,
    responseSchema: extractedPostingResponseSchema as unknown as Record<string, unknown>,
    validator: extractedPostingSchema,
  });
  const extracted = generated.content;
  if (!extracted.title && !extracted.description) throw new PostingUnavailableError("empty");
  return {
    listing: fromExtraction(extracted, input.url ? normalizeJobUrl(input.url) ?? input.url : null),
    requirements: extracted.requirements,
    contact: { name: extracted.contactName, email: extracted.contactEmail, handle: extracted.contactHandle },
    channel: extracted.channel,
    method: "ai",
    model: generated.model,
  };
}

// Import by URL: the page's JobPosting data when it has it, otherwise AI
// extraction from the page text. Requirements always come from the AI pass when a
// provider is configured, because structured data rarely lists them.
export async function importPostingFromUrl(url: string, locale: "es" | "en", { aiAvailable }: { aiAvailable: boolean }): Promise<ImportedPosting> {
  let html: string;
  let finalUrl = url;
  try {
    const response = await safeFetch(url, { accept: "text/html,application/xhtml+xml" });
    html = response.body.toString("utf8");
    finalUrl = response.url;
  } catch (error) {
    if (error instanceof UnsafeUrlError) throw new PostingUnavailableError("unsafe");
    if (error instanceof FetchFailedError) throw new PostingUnavailableError("blocked");
    throw error;
  }
  const structured = jobPostingFromJsonLd(html, url);
  const page = pageSummary(html);
  if (structured) {
    if (!aiAvailable) return { listing: structured, requirements: [], contact: { name: null, email: null, handle: null }, channel: "portal", method: "jsonld", model: null };
    const extracted = await extractPosting({ text: `${structured.title}\n${structured.company}\n\n${structured.description}`, url, locale }).catch(() => null);
    return {
      listing: structured,
      requirements: extracted?.requirements ?? [],
      contact: extracted?.contact ?? { name: null, email: null, handle: null },
      channel: extracted?.channel ?? "portal",
      method: "jsonld",
      model: extracted?.model ?? null,
    };
  }
  // Login walls return a page without the posting; there is nothing to extract.
  if (!aiAvailable || page.text.length < 200) throw new PostingUnavailableError(page.text.length < 200 ? "blocked" : "empty");
  return extractPosting({ text: [page.title, page.description, page.text].filter(Boolean).join("\n\n"), url: finalUrl === url ? url : finalUrl, locale });
}
