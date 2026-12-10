import "server-only";

import { z } from "zod";

import { Locale } from "@/generated/prisma/client";
import { attachApplicationArtifacts } from "@/data/admin/documents";
import { agentEngines, claimNextAgentTask, finishAgentTask, recordRunner, reportAgentProgress } from "@/data/agent-tasks";
import {
  addApplicationEvent,
  createApplication,
  getApplication,
  getOpportunity,
  listApplications,
  listOpportunities,
  readJobSearchProfile,
  saveOpportunity,
  saveOpportunityMatch,
} from "@/data/jobs";
import { agentTaskPrompt } from "@/lib/agents/prompt";
import { notifyAgentTask } from "@/lib/notifications/instant";
import { alertLater } from "@/lib/notifications/later";
import { buildApplicationArtifacts, documentSource } from "@/lib/documents/generate";
import { atsGenerationSchema, coverLetterGenerationSchema, customGenerationSchema, customPurposes, messageChannels, messageGenerationSchema } from "@/lib/documents/schemas";
import { createSourceHash } from "@/lib/documents/source-hash";
import { saveTextArtifact, TextDocumentInvalidError } from "@/lib/documents/text-documents";
import { candidateSummary, matchSchema } from "@/lib/jobs/match";
import { isoDate, normalizeJobUrl, portalFromUrl } from "@/lib/jobs/normalize";
import { applicationStatuses, opportunityStatuses, requirementsSchema } from "@/lib/jobs/schemas";
import { jobWorkModes } from "@/lib/jobs/vocabulary";

// Tools offered to Claude Code. They read the owner's data and save
// opportunities, scores, drafts and notes. There is deliberately no tool that
// sends anything or changes an application's status: sending always happens in
// the admin panel after the owner reviews it, and status changes are proposed.

const source = "mcp" as const;
const uuid = z.uuid();
const optional = (schema: z.ZodString) => schema.optional();

type Tool<T extends z.ZodType> = {
  name: string;
  title: string;
  description: string;
  input: T;
  readOnly: boolean;
  // Called by the runner on the owner's computer, not offered to agents.
  hidden?: boolean;
  run: (input: z.infer<T>) => Promise<unknown>;
};

function tool<T extends z.ZodType>(definition: Tool<T>) {
  return definition;
}

export class ToolInputError extends Error {}

export const tools = [
  tool({
    name: "get_candidate_profile",
    title: "Candidate profile",
    description: "The owner's canonical CV (experience, projects, skills with their slugs) and job search preferences. Read it before evaluating postings or drafting documents.",
    input: z.object({ locale: z.enum(["es", "en"]).optional() }),
    readOnly: true,
    run: async ({ locale }) => {
      const profile = await readJobSearchProfile();
      const portfolio = await documentSource(locale ?? profile.locale, "documents");
      return {
        preferences: profile,
        candidate: candidateSummary(portfolio),
        slugs: {
          experience: portfolio.experience.map((item) => ({ slug: item.slug, label: `${item.role} · ${item.company}` })),
          projects: portfolio.projects.map((item) => ({ slug: item.slug, label: item.name })),
          skills: portfolio.skillCategories.flatMap((category) => category.skills.map((skill) => ({ slug: skill.slug, label: skill.name }))),
        },
      };
    },
  }),
  tool({
    name: "search_opportunities",
    title: "Search opportunities",
    description: "Lists saved job opportunities, best fit first within each page.",
    input: z.object({ query: optional(z.string().max(120)), status: z.enum([...opportunityStatuses, "open"]).optional(), minScore: z.number().int().min(0).max(100).optional(), page: z.number().int().min(1).optional() }),
    readOnly: true,
    run: async ({ query, status, minScore, page }) => listOpportunities({ query, status, minScore }, page ?? 1),
  }),
  tool({
    name: "get_opportunity",
    title: "Get opportunity",
    description: "Full description, requirements and fit score of one opportunity.",
    input: z.object({ id: uuid }),
    readOnly: true,
    run: async ({ id }) => (await getOpportunity(id)) ?? { error: "not_found" },
  }),
  tool({
    name: "create_opportunity",
    title: "Save an opportunity",
    description: "Saves a job opening you found or the owner shared. Known postings (same URL, or same company, title and location) are not duplicated. It appears as a new opportunity in the admin panel.",
    input: z.object({
      url: z.url({ protocol: /^https?$/ }).max(2_000).optional(),
      company: z.string().trim().min(1).max(120),
      title: z.string().trim().min(1).max(200),
      location: optional(z.string().max(200)),
      workMode: z.enum(jobWorkModes).optional(),
      salaryText: optional(z.string().max(120)),
      description: z.string().trim().min(40).max(40_000),
      deadline: z.iso.date().optional(),
      requirements: requirementsSchema.optional(),
    }),
    readOnly: false,
    run: async (input) => {
      const url = input.url ? normalizeJobUrl(input.url) ?? input.url : null;
      return saveOpportunity({
        url,
        portal: url ? portalFromUrl(url) : "other",
        company: input.company,
        title: input.title,
        location: input.location ?? null,
        workMode: input.workMode ?? "any",
        salaryText: input.salaryText ?? null,
        description: input.description,
        postedAt: null,
        deadlineAt: isoDate(input.deadline),
      }, { requirements: input.requirements, origin: source, status: "new" });
    },
  }),
  tool({
    name: "save_opportunity_score",
    title: "Save a fit score",
    description: "Stores your assessment of how well the candidate fits an opportunity (0-100) with concrete strengths and gaps. It replaces the previous score.",
    input: matchSchema.extend({ id: uuid }),
    readOnly: false,
    run: async ({ id, ...match }) => {
      if (!(await getOpportunity(id))) return { error: "not_found" };
      await saveOpportunityMatch(id, { ...match, model: "claude-code", scoredAt: new Date().toISOString() }, `mcp:${Date.now()}`);
      return { saved: true };
    },
  }),
  tool({
    name: "list_applications",
    title: "List applications",
    description: "The owner's applications with status, channel, documents and follow-up dates.",
    input: z.object({ query: optional(z.string().max(120)), statuses: z.array(z.enum(applicationStatuses)).optional() }),
    readOnly: true,
    run: async ({ query, statuses }) => listApplications({ query, statuses }),
  }),
  tool({
    name: "get_application",
    title: "Get application",
    description: "One application with its documents, private links, what was sent and its timeline.",
    input: z.object({ id: uuid }),
    readOnly: true,
    run: async ({ id }) => (await getApplication(id)) ?? { error: "not_found" },
  }),
  tool({
    name: "prepare_application",
    title: "Prepare an application",
    description: "Creates (or returns) the application for an opportunity, in the Preparing status. Nothing is sent.",
    input: z.object({ opportunityId: uuid }),
    readOnly: false,
    run: async ({ opportunityId }) => {
      const opportunity = await getOpportunity(opportunityId);
      if (!opportunity) return { error: "not_found" };
      const profile = await readJobSearchProfile();
      return createApplication({ locale: profile.locale, company: opportunity.company, role: opportunity.title, sourceUrl: opportunity.url, jobDescription: opportunity.description, channel: "portal", portal: opportunity.portal, opportunityId, origin: source });
    },
  }),
  tool({
    name: "save_application_documents",
    title: "Save a tailored CV and cover letter",
    description: "Saves an ATS CV and a cover letter for an application. Use the slugs from get_candidate_profile: every experience and project slug exactly once, and only existing skill slugs. The owner reviews them before sending.",
    input: z.object({ applicationId: uuid, locale: z.enum(["es", "en"]), ats: atsGenerationSchema, cover: coverLetterGenerationSchema }),
    readOnly: false,
    run: async ({ applicationId, locale, ats, cover }) => {
      const application = await getApplication(applicationId);
      if (!application) return { error: "not_found" };
      const portfolio = await documentSource(locale, "documents");
      let artifacts;
      try {
        artifacts = buildApplicationArtifacts(portfolio, { locale, company: application.company, role: application.role }, ats, cover);
      } catch (error) {
        throw new ToolInputError(error instanceof Error ? error.message : "Invalid documents");
      }
      await attachApplicationArtifacts({
        id: crypto.randomUUID(),
        applicationId,
        publicationVersion: portfolio.publicationVersion,
        locale: locale === "es" ? Locale.ES : Locale.EN,
        company: application.company,
        role: application.role,
        sourceUrl: application.sourceUrl,
        jobDescription: application.jobDescription,
        notes: null,
        sourceHash: createSourceHash({ applicationId, ats, cover }),
        model: "claude-code",
        source: "MCP",
        ...artifacts,
      });
      return { saved: true };
    },
  }),
  tool({
    name: "save_document_draft",
    title: "Save a message or custom document",
    description: "Saves a direct message (LinkedIn, Instagram, WhatsApp, email body) or a custom document (screening answers, proposal, motivation letter...) for an application. Message bodies must respect the channel limit (LinkedIn 1900, Instagram 1000, WhatsApp 1500, email 4000 characters).",
    input: z.object({
      applicationId: uuid,
      locale: z.enum(["es", "en"]),
      message: z.object({ channel: z.enum(messageChannels), recipient: optional(z.string().max(200)), content: messageGenerationSchema }).optional(),
      custom: z.object({ purpose: z.enum(customPurposes), content: customGenerationSchema }).optional(),
    }),
    readOnly: false,
    run: async ({ applicationId, locale, message, custom }) => {
      if (Boolean(message) === Boolean(custom)) throw new ToolInputError("Provide exactly one of message or custom");
      const common = { applicationId, locale, model: "claude-code", source: "MCP" as const };
      try {
        const saved = message
          ? await saveTextArtifact({ ...common, kind: "message", channel: message.channel, recipient: message.recipient ?? null, content: message.content })
          : await saveTextArtifact({ ...common, kind: "custom", purpose: custom!.purpose, content: custom!.content });
        return saved ? { saved: true, id: saved.id } : { error: "not_found" };
      } catch (error) {
        if (error instanceof TextDocumentInvalidError) throw new ToolInputError("The document does not match its schema or exceeds the channel limit");
        throw error;
      }
    },
  }),
  tool({
    name: "add_application_note",
    title: "Add a note or propose a status",
    description: "Adds a note to an application's timeline. Optionally proposes a new status; the owner applies it with one click in the admin panel.",
    input: z.object({ applicationId: uuid, text: z.string().trim().min(1).max(4_000), proposedStatus: z.enum(applicationStatuses).optional() }),
    readOnly: false,
    run: async ({ applicationId, text, proposedStatus }) => {
      if (!(await getApplication(applicationId))) return { error: "not_found" };
      await addApplicationEvent(applicationId, "note", source, { text, ...(proposedStatus ? { proposedStatus } : {}) });
      return { saved: true };
    },
  }),
  tool({
    name: "next_agent_task",
    title: "Claim the next task",
    description: "Used by the portfolio runner on the owner's computer to pick up the next task queued from the admin panel.",
    input: z.object({
      runner: z.string().trim().min(1).max(80),
      engines: z.array(z.enum(agentEngines)).min(1).max(agentEngines.length),
      version: optional(z.string().max(40)),
    }),
    readOnly: false,
    hidden: true,
    run: async ({ runner, engines, version }) => {
      const unique = [...new Set(engines)];
      await recordRunner(runner, unique, version ?? null);
      const task = await claimNextAgentTask(runner, unique);
      if (!task) return { task: null };
      const profile = await readJobSearchProfile();
      return { task: { id: task.id, kind: task.kind, engine: task.engine, prompt: agentTaskPrompt(task, profile.locale) } };
    },
  }),
  tool({
    name: "report_task_progress",
    title: "Report task progress",
    description: "Tells the owner what you are doing on a task from the admin panel, in one short sentence. Call it at the start of each step.",
    input: z.object({ taskId: uuid, text: optional(z.string().trim().min(1).max(280)) }),
    readOnly: false,
    run: async ({ taskId, text }) => ((await reportAgentProgress(taskId, text)) ? { saved: true } : { error: "not_running" }),
  }),
  tool({
    name: "complete_agent_task",
    title: "Complete a task",
    description: "Marks a task from the admin panel as done, with a short summary for the owner: what you saved, your recommendation and anything to check before sending.",
    input: z.object({ taskId: uuid, summary: z.string().trim().min(1).max(4_000) }),
    readOnly: false,
    run: async ({ taskId, summary }) => finished(taskId, await finishAgentTask(taskId, { status: "done", summary })),
  }),
  tool({
    name: "fail_agent_task",
    title: "Give up on a task",
    description: "Marks a task from the admin panel as failed when it cannot be done, with the reason for the owner.",
    input: z.object({ taskId: uuid, reason: z.string().trim().min(1).max(1_000) }),
    readOnly: false,
    run: async ({ taskId, reason }) => finished(taskId, await finishAgentTask(taskId, { status: "failed", error: reason })),
  }),
];

// A finished task tells the owner by email, if they asked for it, once the agent has its answer.
function finished(taskId: string, saved: boolean) {
  if (!saved) return { error: "not_running" };
  alertLater(() => notifyAgentTask(taskId));
  return { saved: true };
}

export function toolDescriptors() {
  return tools.filter((item) => !item.hidden).map((item) => {
    const inputSchema = z.toJSONSchema(item.input, { io: "input" }) as Record<string, unknown>;
    delete inputSchema.$schema;
    return {
      name: item.name,
      title: item.title,
      description: item.description,
      inputSchema,
      annotations: { readOnlyHint: item.readOnly, destructiveHint: false, idempotentHint: item.readOnly, openWorldHint: false },
    };
  });
}

export async function callTool(name: string, args: unknown) {
  const definition = tools.find((item) => item.name === name);
  if (!definition) return null;
  const parsed = definition.input.safeParse(args ?? {});
  if (!parsed.success) throw new ToolInputError(z.prettifyError(parsed.error));
  return (definition.run as (input: unknown) => Promise<unknown>)(parsed.data);
}
