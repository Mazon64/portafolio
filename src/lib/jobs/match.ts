import { createHash } from "node:crypto";

import { z } from "zod";

import type { PortfolioDto } from "@/data/portfolio.types";
import type { JobListing, JobWorkModeName } from "./normalize";

// What the owner is looking for. Mirrors JobSearchProfile without Prisma types.
export type SearchCriteria = {
  roles: string[];
  keywords: string[];
  exclusions: string[];
  locations: string[];
  workMode: JobWorkModeName;
  seniority: string | null;
  minSalary: number | null;
  currency: string | null;
  locale: "es" | "en";
};

const fold = (value: string | null | undefined) => (value ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
const contains = (haystack: string, needle: string) => {
  const term = fold(needle).trim();
  if (!term) return false;
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`).test(haystack);
};

export type Prefilter = { pass: boolean; hits: string[]; reason: "excluded" | "work-mode" | "location" | "no-match" | null };

// Cheap, deterministic screening before any AI call: exclusions, work mode,
// location and at least one role or keyword in the title or description.
export function prefilter(listing: Pick<JobListing, "title" | "company" | "description" | "location" | "workMode">, criteria: SearchCriteria): Prefilter {
  const title = fold(`${listing.title} ${listing.company}`);
  const body = fold(`${listing.title}\n${listing.description.slice(0, 20_000)}`);
  if (criteria.exclusions.some((term) => contains(title, term))) return { pass: false, hits: [], reason: "excluded" };
  if (criteria.workMode !== "any" && listing.workMode !== "any" && listing.workMode !== criteria.workMode) {
    // Someone open to hybrid work also takes remote roles.
    if (!(criteria.workMode === "hybrid" && listing.workMode === "remote")) return { pass: false, hits: [], reason: "work-mode" };
  }
  if (criteria.locations.length && listing.workMode !== "remote" && listing.location) {
    const location = fold(listing.location);
    if (!criteria.locations.some((place) => contains(location, place)) && !/remot|anywhere|worldwide/.test(location)) {
      return { pass: false, hits: [], reason: "location" };
    }
  }
  const terms = [...criteria.roles, ...criteria.keywords];
  const hits = terms.filter((term) => contains(body, term));
  if (terms.length && !hits.length) return { pass: false, hits, reason: "no-match" };
  return { pass: true, hits, reason: null };
}

// Compact candidate summary for scoring: enough to judge fit, small enough to
// score many postings.
export function candidateSummary(portfolio: PortfolioDto) {
  return {
    title: portfolio.profile.title,
    summary: portfolio.profile.longBio.slice(0, 1_500),
    experience: portfolio.experience.map((item) => ({
      role: item.role,
      company: item.company,
      period: `${item.startDate.slice(0, 7)} – ${item.endDate?.slice(0, 7) ?? "present"}`,
      description: item.description.slice(0, 700),
    })),
    education: portfolio.education.map((item) => `${item.degree} · ${item.institution}`),
    skills: portfolio.skillCategories.flatMap((category) => category.skills.map((skill) => skill.name)),
    projects: portfolio.projects.slice(0, 12).map((project) => ({ name: project.name, stack: project.techStack, summary: project.summary.slice(0, 300) })),
  };
}

export const matchSchema = z.object({
  score: z.number().int().min(0).max(100),
  recommendation: z.enum(["apply", "consider", "skip"]),
  summary: z.string().min(1).max(400),
  strengths: z.array(z.string().min(1).max(240)).max(5),
  gaps: z.array(z.string().min(1).max(240)).max(5),
});
export type JobMatch = z.infer<typeof matchSchema> & { model: string; scoredAt: string };

export const matchResponseSchema = {
  type: "object",
  additionalProperties: false,
  required: ["score", "recommendation", "summary", "strengths", "gaps"],
  properties: {
    score: { type: "integer", minimum: 0, maximum: 100 },
    recommendation: { type: "string", enum: ["apply", "consider", "skip"] },
    summary: { type: "string" },
    strengths: { type: "array", items: { type: "string" } },
    gaps: { type: "array", items: { type: "string" } },
  },
};

export function matchInstruction(locale: "es" | "en") {
  const language = locale === "es" ? "Spanish" : "English";
  return `Assess how well the candidate fits the job posting, in ${language}. Score 0-100 where 80+ means a strong fit worth applying today, 50-79 a reasonable fit with gaps, and below 50 a poor fit. Weigh the posting's must-have requirements against documented experience, skills and projects, then the owner's search preferences (roles, seniority, location, work mode, salary). Strengths and gaps must cite concrete requirements and concrete evidence; never invent experience. Keep the summary to one or two sentences.`;
}

// Fingerprint of everything that determines a score; a change invalidates it.
export function matchHash(listing: Pick<JobListing, "title" | "company" | "description" | "location" | "workMode" | "salaryText">, criteria: SearchCriteria, candidate: unknown, signature: string) {
  return createHash("sha256")
    .update(JSON.stringify({ listing: [listing.title, listing.company, listing.description, listing.location, listing.workMode, listing.salaryText], criteria, candidate, signature }))
    .digest("hex");
}
