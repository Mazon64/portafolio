import "server-only";

import { JobWorkMode } from "@/generated/prisma/client";
import {
  insertDiscoveredOpportunities,
  listJobSources,
  opportunitiesToScore,
  readJobSearchProfile,
  recordSourceFetch,
  saveOpportunityMatch,
} from "@/data/jobs";
import { generateStructured, resolveStructuredTask, structuredSignature } from "@/lib/ai/structured";
import { documentSource } from "@/lib/documents/generate";
import { candidateSummary, matchHash, matchInstruction, matchResponseSchema, matchSchema, prefilter, type JobMatch, type SearchCriteria } from "./match";
import type { JobWorkModeName } from "./normalize";
import { fetchSourceListings } from "./sources";

export type DiscoveryReport = {
  sources: Array<{ id: string; label: string; fetched: number; kept: number; inserted: number; error: string | null }>;
  scored: number;
  scoreErrors: number;
};

// Reads every enabled source (or the ones given), keeps the postings that pass
// the deterministic filter and stores the new ones. Scoring runs afterwards.
export async function discoverOpportunities(sourceIds?: string[]): Promise<DiscoveryReport["sources"]> {
  const [criteria, sources] = await Promise.all([readJobSearchProfile(), listJobSources()]);
  const selected = sources.filter((source) => (sourceIds ? sourceIds.includes(source.id) : source.enabled));
  const report: DiscoveryReport["sources"] = [];
  for (const source of selected) {
    try {
      const listings = await fetchSourceListings(source.kind, source.identifier, source.label);
      const kept = listings.filter((listing) => prefilter(listing, criteria).pass);
      const inserted = await insertDiscoveredOpportunities(kept, source.id, "system");
      await recordSourceFetch(source.id, null);
      report.push({ id: source.id, label: source.label, fetched: listings.length, kept: kept.length, inserted, error: null });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      await recordSourceFetch(source.id, message);
      report.push({ id: source.id, label: source.label, fetched: 0, kept: 0, inserted: 0, error: message });
    }
  }
  return report;
}

type ScoringContext = { criteria: SearchCriteria; candidate: ReturnType<typeof candidateSummary>; signature: string };

async function scoringContext(): Promise<ScoringContext | null> {
  if (!(await resolveStructuredTask("jobs"))) return null;
  const criteria = await readJobSearchProfile();
  const portfolio = await documentSource(criteria.locale, "documents");
  return { criteria, candidate: candidateSummary(portfolio), signature: await structuredSignature("jobs") };
}

type Scorable = { id: string; title: string; company: string; description: string; location: string | null; workMode: JobWorkMode; salaryText: string | null; matchHash: string | null };

async function scoreOne(row: Scorable, context: ScoringContext): Promise<boolean> {
  const listing = { ...row, workMode: row.workMode.toLowerCase() as JobWorkModeName };
  // A score saved from Claude Code is kept until the owner asks to score again.
  if (row.matchHash?.startsWith("mcp:")) return false;
  const hash = matchHash(listing, context.criteria, context.candidate, context.signature);
  if (row.matchHash === hash) return false;
  const generated = await generateStructured({
    domain: "jobs",
    instruction: matchInstruction(context.criteria.locale),
    source: {
      posting: { company: row.company, title: row.title, location: row.location, workMode: listing.workMode, salary: row.salaryText, description: row.description.slice(0, 16_000) },
      searchPreferences: context.criteria,
      candidate: context.candidate,
    },
    responseSchema: matchResponseSchema,
    validator: matchSchema,
  });
  const match: JobMatch = { ...generated.content, model: generated.model, scoredAt: new Date().toISOString() };
  await saveOpportunityMatch(row.id, match, hash);
  return true;
}

// Scores open opportunities whose inputs changed since their last score, up to a
// limit per run so a large board does not exhaust the provider quota.
export async function scorePendingOpportunities(limit = 15): Promise<{ scored: number; errors: number; available: boolean }> {
  const context = await scoringContext();
  if (!context) return { scored: 0, errors: 0, available: false };
  const candidates = await opportunitiesToScore(limit);
  let scored = 0;
  let errors = 0;
  for (const row of candidates) {
    if (scored >= limit) break;
    try {
      if (await scoreOne(row, context)) scored += 1;
    } catch (error) {
      errors += 1;
      console.error("Failed to score opportunity", row.id, error instanceof Error ? error.message : error);
      if (errors >= 3) break;
    }
  }
  return { scored, errors, available: true };
}

export async function scoreOpportunityNow(row: Scorable): Promise<"scored" | "unchanged" | "unavailable"> {
  const context = await scoringContext();
  if (!context) return "unavailable";
  return (await scoreOne(row, context)) ? "scored" : "unchanged";
}

export async function runDiscovery({ sourceIds, scoreLimit = 15 }: { sourceIds?: string[]; scoreLimit?: number } = {}): Promise<DiscoveryReport> {
  const sources = await discoverOpportunities(sourceIds);
  const scoring = await scorePendingOpportunities(scoreLimit);
  return { sources, scored: scoring.scored, scoreErrors: scoring.errors };
}
