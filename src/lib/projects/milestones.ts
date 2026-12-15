import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { SourceChunk } from "./github";
import { localizedText, milestonesSchema, type ProjectMilestones } from "./schemas";

// ai-v2: product-level goals. Goals stored under an earlier policy are derived again once
// instead of being carried forward, because that policy allowed implementation details.
export const MILESTONE_POLICY = "ai-v2";

export const generatedMilestonesSchema = z.array(z.object({
  scope: z.enum(["PROJECT", "CONTRIBUTION"]).optional(),
  previousId: z.string().nullable(),
  title: localizedText,
  status: z.enum(["completed", "pending", "unverified"]),
  reason: localizedText,
  // A citation too short to prove anything is dropped when it is verified, not by rejecting
  // the whole answer; extra goals give way in resolveMilestones, which keeps at most 20.
  citations: z.array(z.object({ sourceId: z.string(), quote: z.string().trim().min(1).max(800) })).max(3),
})).max(40);

function evidenceText(path: string, content: string) {
  // Compare readable Markdown text rather than its inline code/link delimiters.
  // Preserve words, punctuation and code-file syntax; never use fuzzy matching.
  return /\.md$/i.test(path) ? content.replace(/\[([^\]\n]+)\]\([^\s)]+\)/g, "$1").replace(/`/g, "") : content;
}

// Images, dependency declarations and file names alone cannot establish a goal's completion.
export function milestoneSources(chunks: SourceChunk[]) {
  return chunks.filter((chunk) => !/\.(png|jpe?g|webp)$/i.test(chunk.path) && chunk.path !== "GitHub metadata" &&
    !/(^|\/)(package\.json|pyproject\.toml|requirements\.txt|go\.mod|Cargo\.toml|pom\.xml|composer\.json)$/.test(chunk.path))
    .map((chunk, index) => ({ id: `source-${index}`, ...chunk, content: evidenceText(chunk.path, chunk.content) }));
}

const normalize = (text: string) => text.replace(/\s+/g, " ").trim();

// The same verbatim test resolveMilestones applies to citations.
export function quoteSupported(path: string, content: string, quote: string) {
  const readable = normalize(evidenceText(path, quote));
  return readable.length >= 20 && normalize(evidenceText(path, content)).includes(readable);
}

const UNSUPPORTED_REASON = {
  es: "La evidencia citada no se pudo verificar en esta sincronización.",
  en: "The cited evidence could not be verified in this sync.",
};
const NOT_REEVALUATED_REASON = {
  es: "No se reevaluó en esta sincronización; queda sin verificar.",
  en: "It was not reevaluated in this sync, so it stays unverified.",
};

type ResolvedMilestone = ProjectMilestones[number];

const unverifiedGoal = (goal: ProjectMilestones[number], reason: typeof UNSUPPORTED_REASON): ResolvedMilestone => ({
  scope: goal.scope ?? "PROJECT", id: goal.id, title: goal.title, weight: 1, completed: false, evidence: "",
  assessment: { status: "unverified", reason, citations: [] },
});

// Unsupported model output is dropped or downgraded, never published and never fatal:
// one paraphrased quote must not block the whole snapshot. New goals need verified
// quotes; previous goals keep their identity and fall back to unverified.
export function resolveMilestones(value: unknown, chunks: SourceChunk[], previous: ProjectMilestones): ProjectMilestones {
  const generated = generatedMilestonesSchema.parse(value);
  const sources = new Map(milestoneSources(chunks).map((source) => [source.id, source]));
  const titleKey = (title: { en: string }) => normalize(title.en).toLowerCase();
  const previousById = new Map(previous.map((milestone) => [milestone.id, milestone]));
  const previousByTitle = new Map(previous.map((milestone) => [titleKey(milestone.title), milestone.id]));
  const seen = new Set<string>();
  // Titles of every previous goal, so a repeated goal cannot appear again as new.
  const titles = new Set(previous.map((milestone) => titleKey(milestone.title)));
  const result: ResolvedMilestone[] = [];
  const newIds = new Set<string>();
  for (const milestone of generated) {
    let previousId = milestone.previousId !== null && previousById.has(milestone.previousId) ? milestone.previousId : null;
    // A previous goal returned without (or with an invented) identity keeps its own.
    if (previousId === null) previousId = previousByTitle.get(titleKey(milestone.title)) ?? null;
    if (previousId !== null && seen.has(previousId)) continue;
    if (previousId === null) {
      if (titles.has(titleKey(milestone.title))) continue;
      titles.add(titleKey(milestone.title));
    } else {
      seen.add(previousId);
      titles.add(titleKey(milestone.title));
    }
    const previousGoal = previousId === null ? undefined : previousById.get(previousId);
    // Previous scopes are preserved; the model cannot move a goal between them.
    const scope = previousGoal ? previousGoal.scope ?? "PROJECT" : milestone.scope ?? "PROJECT";
    const verified = milestone.citations.flatMap(({ sourceId, quote }) => {
      const source = sources.get(sourceId);
      const readableQuote = source ? evidenceText(source.path, quote) : quote;
      if (!source || normalize(readableQuote).length < 20 || !normalize(source.content).includes(normalize(readableQuote))) return [];
      return [{ source, citation: { path: source.path, url: source.sourceUrl, sourceHash: source.sourceHash, quote: readableQuote } }];
    });
    const attributed = verified.some(({ source }) => source.contributorId);
    const grounded = verified.length > 0 && (scope !== "CONTRIBUTION" || attributed || milestone.status === "unverified");
    if (!previousGoal) {
      if (!grounded) continue;
    } else if (!grounded && milestone.status !== "unverified") {
      result.push(unverifiedGoal(previousGoal, UNSUPPORTED_REASON));
      continue;
    }
    const citations = verified.map(({ citation }) => citation);
    const id = previousGoal?.id ?? `goal-${randomUUID()}`;
    if (!previousGoal) newIds.add(id);
    result.push({
      scope, id, title: milestone.title,
      weight: 1, completed: milestone.status === "completed", evidence: citations[0]?.url ?? "",
      assessment: { status: milestone.status, reason: milestone.reason, citations },
    });
  }
  // A smaller discovery window must not silently remove unfinished goals or inflate progress.
  const kept = [...result, ...previous.filter((milestone) => !seen.has(milestone.id)).map((milestone) => unverifiedGoal(milestone, NOT_REEVALUATED_REASON))];
  // Previous goals always fit (they were stored within the limit); new ones give way.
  for (let index = kept.length - 1; kept.length > 20 && index >= 0; index -= 1) if (newIds.has(kept[index].id)) kept.splice(index, 1);
  return milestonesSchema.parse(kept);
}
