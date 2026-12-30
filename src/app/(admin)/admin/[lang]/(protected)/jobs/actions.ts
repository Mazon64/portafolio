"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { DeleteActionState } from "@/components/admin/delete-form";
import { isDocumentGenerationEnabled, isJobSearchEnabled } from "@/lib/platform/features";
import {
  addApplicationEvent,
  createApplication,
  createJobSource,
  createShareLink,
  deleteApplication,
  deleteJobSource,
  getApplication,
  getOpportunity,
  JobSearchUnavailableError,
  readJobSearchProfile,
  recordApplicationSent,
  revokeShareLink,
  saveOpportunity,
  setOpportunityStatus,
  updateApplication,
  updateJobSource,
  writeJobSearchProfile,
} from "@/data/jobs";
import { ApplicationNotFoundError } from "@/data/admin/documents";
import { hasLocale, type Locale } from "@/i18n/config";
import { resolveStructuredTask } from "@/lib/ai/structured";
import { requireAdmin } from "@/lib/auth/authorization";
import { generateApplicationDocuments, type ApplicationDocumentsDraft } from "@/lib/documents/generate";
import { customPurposes, messageChannels, type CustomGeneration, type MessageGeneration } from "@/lib/documents/schemas";
import { generateTextDocument, saveTextDocumentDraft, TextDocumentInvalidError, type TextDocumentDraft } from "@/lib/documents/text-documents";
import { runDiscovery, scoreOpportunityNow } from "@/lib/jobs/discovery";
import { extractPosting, importPostingFromUrl, PostingUnavailableError } from "@/lib/jobs/extract";
import { jobPortals, jobWorkModes, portalFromUrl } from "@/lib/jobs/normalize";
import { applicationChannels, applicationStatuses, opportunityStatuses } from "@/lib/jobs/schemas";
import { sendApplicationEmail, shareUrl } from "@/lib/jobs/send";
import { identifierFromInput, jobSourceKinds, sourceIdentifier } from "@/lib/jobs/sources";
import { getPrisma } from "@/lib/prisma";

// Every action checks the administrator session and the JOB_SEARCH_ENABLED flag
// (which already requires CMS writes and is off in Preview).

type Status = "idle" | "success" | "invalid" | "disabled" | "unavailable" | "conflict" | "not-found" | "error";

async function allowed() {
  try {
    await requireAdmin();
    return isJobSearchEnabled();
  } catch {
    return false;
  }
}

function localeOf(formData: FormData): Locale {
  const value = formData.get("lang");
  return typeof value === "string" && hasLocale(value) ? value : "es";
}

const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) => z.string().trim().max(max).transform((value) => value || null);
const optionalUrl = z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(2_000)]).transform((value) => value || null);
const list = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? [...new Set(value.split(/[\n,]/).map((item) => item.trim()).filter(Boolean))].slice(0, 30) : [];
};
const field = (formData: FormData, name: string) => formData.get(name) ?? "";

function refresh(locale: Locale, ...paths: string[]) {
  revalidatePath(`/admin/${locale}/jobs`, "layout");
  revalidatePath(`/admin/${locale}`);
  for (const path of paths) revalidatePath(path);
}

function failure(error: unknown, context: string): { status: Status } {
  if (error instanceof JobSearchUnavailableError) return { status: "unavailable" };
  console.error(context, error);
  return { status: "error" };
}

// ---------------------------------------------------------------------------
// Opportunities

export type ImportState = { status: Status | "blocked" | "unsafe" | "empty" | "no-ai"; opportunityId?: string; created?: boolean };

export async function importOpportunityAction(_state: ImportState, formData: FormData): Promise<ImportState> {
  if (!(await allowed())) return { status: "disabled" };
  const input = z.object({ url: optionalUrl, text: text(40_000) }).safeParse({ url: field(formData, "url"), text: field(formData, "text") });
  if (!input.success || (!input.data.url && input.data.text.length < 80)) return { status: "invalid" };
  const locale = localeOf(formData);
  const aiAvailable = Boolean(await resolveStructuredTask("jobs"));
  try {
    const imported = input.data.text.length >= 80
      ? aiAvailable ? await extractPosting({ text: input.data.text, url: input.data.url, locale }) : null
      : await importPostingFromUrl(input.data.url!, locale, { aiAvailable });
    if (!imported) return { status: "no-ai" };
    const saved = await saveOpportunity(imported.listing, { requirements: imported.requirements, origin: "user", status: "saved" });
    if (aiAvailable) {
      const row = await getPrisma().jobOpportunity.findUnique({ where: { id: saved.id }, select: { id: true, title: true, company: true, description: true, location: true, workMode: true, salaryText: true, matchHash: true } });
      if (row) await scoreOpportunityNow(row).catch((error) => console.error("Failed to score imported opportunity", error));
    }
    refresh(locale);
    return { status: "success", opportunityId: saved.id, created: saved.created };
  } catch (error) {
    if (error instanceof PostingUnavailableError) return { status: error.reason };
    return failure(error, "Failed to import opportunity");
  }
}

export async function setOpportunityStatusAction(formData: FormData) {
  if (!(await allowed())) return;
  const input = z.object({ id: z.uuid(), status: z.enum(opportunityStatuses) }).safeParse({ id: formData.get("id"), status: formData.get("status") });
  if (!input.success) return;
  await setOpportunityStatus(input.data.id, input.data.status);
  refresh(localeOf(formData));
}

export async function scoreOpportunityAction(formData: FormData) {
  if (!(await allowed())) return;
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  const row = await getPrisma().jobOpportunity.findUnique({ where: { id: id.data }, select: { id: true, title: true, company: true, description: true, location: true, workMode: true, salaryText: true, matchHash: true } });
  if (row) await scoreOpportunityNow({ ...row, matchHash: null }).catch((error) => console.error("Failed to score opportunity", error));
  refresh(localeOf(formData));
}

// Opens (or creates) the application for an opportunity and goes to it.
export async function prepareApplicationAction(formData: FormData) {
  if (!(await allowed())) return;
  const locale = localeOf(formData);
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  const opportunity = await getOpportunity(id.data);
  if (!opportunity) return;
  const profile = await readJobSearchProfile();
  const application = await createApplication({
    locale: profile.locale,
    company: opportunity.company,
    role: opportunity.title,
    sourceUrl: opportunity.url,
    jobDescription: opportunity.description,
    channel: opportunity.portal === "instagram" || opportunity.portal === "social" ? "direct_message" : "portal",
    portal: opportunity.portal,
    opportunityId: opportunity.id,
    origin: "user",
  });
  refresh(locale);
  redirect(`/admin/${locale}/jobs/applications/${application.id}`);
}

export type DiscoveryState = { status: Status; inserted?: number; scored?: number; errors?: number };

export async function runDiscoveryAction(_state: DiscoveryState, formData: FormData): Promise<DiscoveryState> {
  if (!(await allowed())) return { status: "disabled" };
  try {
    const report = await runDiscovery({ scoreLimit: 10 });
    refresh(localeOf(formData));
    return {
      status: "success",
      inserted: report.sources.reduce((total, source) => total + source.inserted, 0),
      scored: report.scored,
      errors: report.sources.filter((source) => source.error).length + report.scoreErrors,
    };
  } catch (error) {
    return failure(error, "Failed to run job discovery");
  }
}

// ---------------------------------------------------------------------------
// Applications

export type FormState = { status: Status; version?: string };

const manualApplicationSchema = z.object({
  company: text(120).min(1),
  role: text(200).min(1),
  sourceUrl: optionalUrl,
  jobDescription: text(30_000).min(40),
  channel: z.enum(applicationChannels),
  contactName: optionalText(120),
  contactEmail: z.union([z.literal(""), z.email().max(200)]).transform((value) => value || null),
});

export async function createApplicationAction(_state: FormState, formData: FormData): Promise<FormState> {
  if (!(await allowed())) return { status: "disabled" };
  const locale = localeOf(formData);
  const input = manualApplicationSchema.safeParse(Object.fromEntries(["company", "role", "sourceUrl", "jobDescription", "channel", "contactName", "contactEmail"].map((name) => [name, field(formData, name)])));
  if (!input.success) return { status: "invalid" };
  let id: string;
  try {
    const profile = await readJobSearchProfile();
    const created = await createApplication({ ...input.data, locale: profile.locale, portal: input.data.sourceUrl ? portalFromUrl(input.data.sourceUrl) : null, origin: "user" });
    id = created.id;
  } catch (error) {
    return failure(error, "Failed to create application");
  }
  refresh(locale);
  redirect(`/admin/${locale}/jobs/applications/${id}`);
}

const applicationPatchSchema = z.object({
  id: z.uuid(),
  updatedAt: z.iso.datetime(),
  status: z.enum(applicationStatuses),
  channel: z.union([z.literal(""), z.enum(applicationChannels)]).transform((value) => value || null),
  portal: z.union([z.literal(""), z.enum(jobPortals)]).transform((value) => value || null),
  contactName: optionalText(120),
  contactEmail: z.union([z.literal(""), z.email().max(200)]).transform((value) => value || null),
  nextFollowUpAt: z.union([z.literal(""), z.iso.date()]).transform((value) => (value ? new Date(`${value}T12:00:00.000Z`).toISOString() : null)),
});

export async function updateApplicationAction(_state: FormState, formData: FormData): Promise<FormState> {
  if (!(await allowed())) return { status: "disabled" };
  const input = applicationPatchSchema.safeParse(Object.fromEntries(["id", "updatedAt", "status", "channel", "portal", "contactName", "contactEmail", "nextFollowUpAt"].map((name) => [name, field(formData, name)])));
  if (!input.success) return { status: "invalid" };
  const { id, updatedAt, ...patch } = input.data;
  try {
    const version = await updateApplication(id, updatedAt, patch);
    if (!version) return { status: "conflict" };
    const locale = localeOf(formData);
    refresh(locale, `/admin/${locale}/jobs/applications/${id}`);
    return { status: "success", version };
  } catch (error) {
    return failure(error, "Failed to update application");
  }
}

// Applies a status proposed by the assistant, Claude Code or a Gmail suggestion.
export async function applyProposedStatusAction(formData: FormData) {
  if (!(await allowed())) return;
  const input = z.object({ id: z.uuid(), updatedAt: z.iso.datetime(), status: z.enum(applicationStatuses) }).safeParse({ id: formData.get("id"), updatedAt: formData.get("updatedAt"), status: formData.get("status") });
  if (!input.success) return;
  await updateApplication(input.data.id, input.data.updatedAt, { status: input.data.status });
  const locale = localeOf(formData);
  refresh(locale, `/admin/${locale}/jobs/applications/${input.data.id}`);
}

export async function addNoteAction(_state: FormState, formData: FormData): Promise<FormState> {
  if (!(await allowed())) return { status: "disabled" };
  const input = z.object({ id: z.uuid(), note: text(4_000).min(1) }).safeParse({ id: formData.get("id"), note: formData.get("note") });
  if (!input.success) return { status: "invalid" };
  try {
    await addApplicationEvent(input.data.id, "note", "user", { text: input.data.note });
    const locale = localeOf(formData);
    refresh(locale, `/admin/${locale}/jobs/applications/${input.data.id}`);
    return { status: "success" };
  } catch (error) {
    return failure(error, "Failed to add note");
  }
}

export async function deleteApplicationAction(_state: DeleteActionState, formData: FormData): Promise<DeleteActionState> {
  if (!(await allowed())) return { status: "disabled" };
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { status: "error" };
  const locale = localeOf(formData);
  try {
    if (!(await deleteApplication(id.data))) return { status: "conflict" };
  } catch (error) {
    console.error("Failed to delete application", error);
    return { status: "error" };
  }
  refresh(locale, `/admin/${locale}/documents`);
  redirect(`/admin/${locale}/jobs/applications`);
}

// ---------------------------------------------------------------------------
// Private links

export type ShareState = { status: Status; url?: string; expiresAt?: string };

export async function createShareLinkAction(_state: ShareState, formData: FormData): Promise<ShareState> {
  if (!(await allowed())) return { status: "disabled" };
  const input = z.object({ applicationId: z.uuid(), artifactId: z.uuid(), days: z.coerce.number().int().min(1).max(180) }).safeParse({ applicationId: formData.get("applicationId"), artifactId: formData.get("artifactId"), days: formData.get("days") });
  if (!input.success) return { status: "invalid" };
  try {
    const application = await getApplication(input.data.applicationId);
    if (!application) return { status: "not-found" };
    const link = await createShareLink(application.id, input.data.artifactId, input.data.days);
    if (!link) return { status: "invalid" };
    const locale = localeOf(formData);
    refresh(locale, `/admin/${locale}/jobs/applications/${application.id}`);
    return { status: "success", url: await shareUrl(application.locale, link.token), expiresAt: link.expiresAt };
  } catch (error) {
    return failure(error, "Failed to create share link");
  }
}

export async function revokeShareLinkAction(formData: FormData) {
  if (!(await allowed())) return;
  const input = z.object({ id: z.uuid(), applicationId: z.uuid() }).safeParse({ id: formData.get("id"), applicationId: formData.get("applicationId") });
  if (!input.success) return;
  await revokeShareLink(input.data.id, input.data.applicationId);
  const locale = localeOf(formData);
  refresh(locale, `/admin/${locale}/jobs/applications/${input.data.applicationId}`);
}

// ---------------------------------------------------------------------------
// Sending

const sharingSchema = z.object({ email: z.boolean(), phone: z.boolean(), portfolioUrl: z.boolean(), socialLinks: z.boolean(), linkExpiryDays: z.coerce.number().int().min(1).max(180) });

export type SendState = { status: Status | "unconfigured" | "unconfirmed" | "failed" | "uncertain" | "sent" | "marked" };

export async function sendApplicationEmailAction(_state: SendState, formData: FormData): Promise<SendState> {
  if (!(await allowed())) return { status: "disabled" };
  if (formData.get("confirm") !== "on") return { status: "unconfirmed" };
  const input = z.object({
    applicationId: z.uuid(),
    updatedAt: z.iso.datetime(),
    requestKey: z.uuid(),
    to: z.email().max(200),
    subject: text(200).min(1),
    body: text(8_000).min(20),
    artifactIds: z.array(z.uuid()).max(5),
    sharing: sharingSchema,
  }).safeParse({
    applicationId: formData.get("applicationId"),
    updatedAt: formData.get("updatedAt"),
    requestKey: formData.get("requestKey"),
    to: formData.get("to"),
    subject: formData.get("subject"),
    body: formData.get("body"),
    artifactIds: formData.getAll("artifactId"),
    sharing: { email: formData.get("shareEmail") === "on", phone: false, portfolioUrl: formData.get("sharePortfolio") === "on", socialLinks: formData.get("shareSocial") === "on", linkExpiryDays: formData.get("linkExpiryDays") },
  });
  if (!input.success) return { status: "invalid" };
  try {
    const profile = await readJobSearchProfile();
    const result = await sendApplicationEmail({ ...input.data, expected: input.data.updatedAt, followUpDays: profile.followUpDays });
    const locale = localeOf(formData);
    refresh(locale, `/admin/${locale}/jobs/applications/${input.data.applicationId}`);
    if (result === "sent" || result === "duplicate") return { status: "sent" };
    if (result === "invalid-document") return { status: "invalid" };
    return { status: result };
  } catch (error) {
    return failure(error, "Failed to send application email");
  }
}

// Portal forms and direct messages are sent by the owner outside the app; this
// records exactly what was shared.
export async function markApplicationSentAction(_state: SendState, formData: FormData): Promise<SendState> {
  if (!(await allowed())) return { status: "disabled" };
  if (formData.get("confirm") !== "on") return { status: "unconfirmed" };
  const input = z.object({
    applicationId: z.uuid(),
    updatedAt: z.iso.datetime(),
    channel: z.enum(["portal", "direct_message", "referral", "other"]),
    artifactIds: z.array(z.uuid()).max(8),
    message: text(8_000),
    destination: optionalText(500),
  }).safeParse({
    applicationId: formData.get("applicationId"),
    updatedAt: formData.get("updatedAt"),
    channel: formData.get("channel"),
    artifactIds: formData.getAll("artifactId"),
    message: field(formData, "message"),
    destination: field(formData, "destination"),
  });
  if (!input.success) return { status: "invalid" };
  try {
    const application = await getApplication(input.data.applicationId);
    if (!application) return { status: "not-found" };
    const documents = input.data.artifactIds.map((id) => application.artifacts.find((artifact) => artifact.id === id));
    if (documents.some((artifact) => !artifact)) return { status: "invalid" };
    const profile = await readJobSearchProfile();
    const snapshot = {
      channel: input.data.channel,
      destination: input.data.destination ?? application.sourceUrl,
      message: input.data.message || null,
      documents: documents.map((artifact) => ({ artifactId: artifact!.id, title: artifact!.title })),
      sentAt: new Date().toISOString(),
    };
    const version = await recordApplicationSent(application.id, { expected: input.data.updatedAt, channel: input.data.channel, snapshot, followUpDays: profile.followUpDays, kind: "marked_sent" });
    if (!version) return { status: "conflict" };
    const locale = localeOf(formData);
    refresh(locale, `/admin/${locale}/jobs/applications/${application.id}`);
    return { status: "marked" };
  } catch (error) {
    return failure(error, "Failed to record application");
  }
}

// ---------------------------------------------------------------------------
// Documents for an application

export type ApplicationDocumentsState = { status: Status | "generated"; applicationDraft?: ApplicationDocumentsDraft };

export async function generateApplicationDocumentsAction(_state: ApplicationDocumentsState, formData: FormData): Promise<ApplicationDocumentsState> {
  if (!(await allowed())) return { status: "disabled" };
  if (!(await isDocumentGenerationEnabled())) return { status: "unavailable" };
  const input = z.object({ applicationId: z.uuid(), locale: z.enum(["es", "en"]), notes: text(4_000) }).safeParse({ applicationId: formData.get("applicationId"), locale: formData.get("locale"), notes: field(formData, "notes") });
  if (!input.success) return { status: "invalid" };
  try {
    const application = await getApplication(input.data.applicationId);
    if (!application) return { status: "not-found" };
    if (application.jobDescription.length < 100) return { status: "invalid" };
    const applicationDraft = await generateApplicationDocuments({
      locale: input.data.locale,
      company: application.company,
      role: application.role,
      sourceUrl: application.sourceUrl?.startsWith("https://") ? application.sourceUrl : null,
      jobDescription: application.jobDescription.slice(0, 30_000),
      notes: input.data.notes || null,
      applicationId: application.id,
    });
    return { status: "generated", applicationDraft };
  } catch (error) {
    return failure(error, "Failed to generate application documents");
  }
}

export type TextDocumentState = { status: Status | "generated" | "saved"; draft?: TextDocumentDraft };

export async function generateTextDocumentAction(_state: TextDocumentState, formData: FormData): Promise<TextDocumentState> {
  if (!(await allowed())) return { status: "disabled" };
  if (!(await isDocumentGenerationEnabled())) return { status: "unavailable" };
  const base = z.object({ applicationId: z.uuid(), locale: z.enum(["es", "en"]), instructions: text(4_000), kind: z.enum(["message", "custom"]) }).safeParse({ applicationId: formData.get("applicationId"), locale: formData.get("locale"), instructions: field(formData, "instructions"), kind: formData.get("kind") });
  if (!base.success) return { status: "invalid" };
  const channel = z.enum(messageChannels).safeParse(formData.get("channel"));
  const purpose = z.enum(customPurposes).safeParse(formData.get("purpose"));
  try {
    const draft = base.data.kind === "message"
      ? channel.success ? await generateTextDocument({ ...base.data, kind: "message", channel: channel.data }) : undefined
      : purpose.success ? await generateTextDocument({ ...base.data, kind: "custom", purpose: purpose.data }) : undefined;
    if (draft === undefined) return { status: "invalid" };
    if (!draft) return { status: "not-found" };
    return { status: "generated", draft };
  } catch (error) {
    return failure(error, "Failed to generate document");
  }
}

const draftSchema = z.object({
  draftId: z.uuid(),
  applicationId: z.uuid(),
  locale: z.enum(["es", "en"]),
  kind: z.enum(["message", "custom"]),
  channel: z.union([z.literal(""), z.enum(messageChannels)]).transform((value) => value || null),
  purpose: z.union([z.literal(""), z.enum(customPurposes)]).transform((value) => value || null),
  instructions: text(4_000),
  sourceHash: z.string().regex(/^[a-f0-9]{64}$/),
  model: text(200).min(1),
  proof: z.string().regex(/^[a-f0-9]{64}$/),
  recipient: optionalText(200),
});

export async function saveTextDocumentAction(_state: TextDocumentState, formData: FormData): Promise<TextDocumentState> {
  if (!(await allowed())) return { status: "disabled" };
  const draft = draftSchema.safeParse(Object.fromEntries(Object.keys(draftSchema.shape).map((name) => [name, field(formData, name)])));
  if (!draft.success) return { status: "invalid" };
  const message: MessageGeneration | null = draft.data.kind === "message"
    ? { subject: String(field(formData, "subject")), greeting: String(field(formData, "greeting")), body: String(field(formData, "body")), closing: String(field(formData, "closing")) }
    : null;
  let custom: CustomGeneration | null = null;
  if (draft.data.kind === "custom") {
    const headings = formData.getAll("sectionHeading").map(String);
    const bodies = formData.getAll("sectionBody").map(String);
    custom = {
      title: String(field(formData, "title")),
      recipient: String(field(formData, "recipient")),
      sections: headings.map((heading, index) => {
        const lines = (bodies[index] ?? "").split(/\r?\n/);
        const bullets = lines.filter((line) => /^\s*[-•]\s+/.test(line)).map((line) => line.replace(/^\s*[-•]\s+/, "").trim()).filter(Boolean);
        const paragraphs = lines.filter((line) => !/^\s*[-•]\s+/.test(line)).join("\n").split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean);
        return { heading: heading.trim(), paragraphs, bullets };
      }).filter((section) => section.paragraphs.length + section.bullets.length > 0),
    };
  }
  try {
    const saved = await saveTextDocumentDraft({ ...draft.data, message, custom });
    if (!saved) return { status: "not-found" };
    const locale = localeOf(formData);
    refresh(locale, `/admin/${locale}/jobs/applications/${draft.data.applicationId}`, `/admin/${locale}/documents`);
    return { status: "saved" };
  } catch (error) {
    if (error instanceof TextDocumentInvalidError) return { status: "invalid" };
    if (error instanceof ApplicationNotFoundError) return { status: "not-found" };
    return failure(error, "Failed to save document");
  }
}

// ---------------------------------------------------------------------------
// Search profile and sources

export async function saveSearchProfileAction(_state: FormState, formData: FormData): Promise<FormState> {
  if (!(await allowed())) return { status: "disabled" };
  const input = z.object({
    expected: z.union([z.literal(""), z.iso.datetime()]),
    workMode: z.enum(jobWorkModes),
    seniority: optionalText(80),
    minSalary: z.union([z.literal(""), z.coerce.number().int().min(0).max(100_000_000)]).transform((value) => (value === "" ? null : value)),
    currency: z.union([z.literal(""), z.string().trim().regex(/^[A-Za-z]{3}$/)]).transform((value) => value.toUpperCase() || null),
    locale: z.enum(["es", "en"]),
    followUpDays: z.coerce.number().int().min(1).max(60),
    linkExpiryDays: z.coerce.number().int().min(1).max(180),
  }).safeParse(Object.fromEntries(["expected", "workMode", "seniority", "minSalary", "currency", "locale", "followUpDays", "linkExpiryDays"].map((name) => [name, field(formData, name)])));
  if (!input.success) return { status: "invalid" };
  try {
    const version = await writeJobSearchProfile({
      roles: list(formData, "roles"),
      keywords: list(formData, "keywords"),
      exclusions: list(formData, "exclusions"),
      locations: list(formData, "locations"),
      workMode: input.data.workMode,
      seniority: input.data.seniority,
      minSalary: input.data.minSalary,
      currency: input.data.currency,
      locale: input.data.locale,
      followUpDays: input.data.followUpDays,
      autoApplyMailSuggestions: formData.get("autoApplyMailSuggestions") === "on",
      sharing: {
        email: formData.get("shareEmail") === "on",
        phone: false,
        portfolioUrl: formData.get("sharePortfolio") === "on",
        socialLinks: formData.get("shareSocial") === "on",
        linkExpiryDays: input.data.linkExpiryDays,
      },
    }, input.data.expected || null);
    if (!version) return { status: "conflict" };
    refresh(localeOf(formData));
    return { status: "success", version };
  } catch (error) {
    return failure(error, "Failed to save search profile");
  }
}

export type SourceState = { status: Status | "duplicate" | "fetch-error"; found?: number };

export async function createSourceAction(_state: SourceState, formData: FormData): Promise<SourceState> {
  if (!(await allowed())) return { status: "disabled" };
  const kind = z.enum(jobSourceKinds).safeParse(formData.get("kind"));
  const label = text(80).min(1).safeParse(formData.get("label"));
  if (!kind.success || !label.success) return { status: "invalid" };
  const identifier = sourceIdentifier[kind.data].safeParse(identifierFromInput(kind.data, String(field(formData, "identifier"))));
  if (!identifier.success) return { status: "invalid" };
  try {
    const id = await createJobSource({ kind: kind.data, identifier: identifier.data, label: label.data });
    if (!id) return { status: "duplicate" };
    const report = await runDiscovery({ sourceIds: [id], scoreLimit: 5 });
    refresh(localeOf(formData));
    const source = report.sources[0];
    return source?.error ? { status: "fetch-error" } : { status: "success", found: source?.inserted ?? 0 };
  } catch (error) {
    return failure(error, "Failed to add job source");
  }
}

export async function toggleSourceAction(formData: FormData) {
  if (!(await allowed())) return;
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  await updateJobSource(id.data, { enabled: formData.get("enabled") === "true" });
  refresh(localeOf(formData));
}

export async function deleteSourceAction(formData: FormData) {
  if (!(await allowed())) return;
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  await deleteJobSource(id.data);
  refresh(localeOf(formData));
}
