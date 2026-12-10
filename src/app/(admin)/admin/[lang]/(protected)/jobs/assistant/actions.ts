"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { isJobSearchEnabled } from "@/lib/platform/features";
import { deleteAssistantThread, findOrCreateThread, getAssistantProposal, linkThread, markProposalApplied } from "@/data/assistant";
import { createApplication, getApplication, readJobSearchProfile, saveOpportunity, setOpportunityRequirements, updateApplication } from "@/data/jobs";
import { hasLocale, type Locale } from "@/i18n/config";
import { resolveStructuredTask } from "@/lib/ai/structured";
import { requireAdmin } from "@/lib/auth/authorization";
import { saveTextArtifact } from "@/lib/documents/text-documents";
import { assistantImageLimit, AssistantImageError, normalizeAssistantImage, runAssistantTurn } from "@/lib/jobs/assistant";
import { isoDate, normalizeJobUrl } from "@/lib/jobs/normalize";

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

export type AssistantState = { status: "idle" | "success" | "invalid" | "disabled" | "no-ai" | "error" | "image-error"; threadId?: string };

export async function sendAssistantMessageAction(_state: AssistantState, formData: FormData): Promise<AssistantState> {
  if (!(await allowed())) return { status: "disabled" };
  if (!(await resolveStructuredTask("assistant"))) return { status: "no-ai" };
  const locale = localeOf(formData);
  const input = z.object({
    threadId: z.union([z.literal(""), z.uuid()]),
    applicationId: z.union([z.literal(""), z.uuid()]),
    opportunityId: z.union([z.literal(""), z.uuid()]),
    text: z.string().trim().max(20_000),
  }).safeParse({ threadId: formData.get("threadId") ?? "", applicationId: formData.get("applicationId") ?? "", opportunityId: formData.get("opportunityId") ?? "", text: formData.get("text") ?? "" });
  const files = formData.getAll("images").filter((value): value is File => value instanceof File && value.size > 0);
  if (!input.success || files.length > assistantImageLimit || (!input.data.text && !files.length)) return { status: "invalid" };
  let images;
  try {
    images = await Promise.all(files.map((file) => normalizeAssistantImage(file)));
  } catch (error) {
    if (error instanceof AssistantImageError) return { status: "image-error" };
    throw error;
  }
  try {
    const profile = await readJobSearchProfile();
    const threadId = input.data.threadId || await findOrCreateThread({
      title: input.data.text.split("\n")[0]?.slice(0, 80) || (locale === "es" ? "Capturas de una oferta" : "Posting screenshots"),
      applicationId: input.data.applicationId || null,
      opportunityId: input.data.opportunityId || null,
    });
    const result = await runAssistantTurn({ threadId, text: input.data.text || (locale === "es" ? "Revisa las imágenes adjuntas." : "Review the attached images."), images, locale: profile.locale });
    if (!result) return { status: "invalid" };
    revalidatePath(`/admin/${locale}/jobs/assistant`);
    return { status: "success", threadId };
  } catch (error) {
    console.error("Job assistant failed", error);
    return { status: "error" };
  }
}

// Applies one stored proposal. The content comes from the database, never from
// the browser, and is validated again by the target operation.
export async function applyProposalAction(formData: FormData) {
  if (!(await allowed())) return;
  const locale = localeOf(formData);
  const input = z.object({ messageId: z.uuid(), proposalId: z.uuid(), prepare: z.boolean() }).safeParse({ messageId: formData.get("messageId"), proposalId: formData.get("proposalId"), prepare: formData.get("prepare") === "true" });
  if (!input.success) return;
  const found = await getAssistantProposal(input.data.messageId, input.data.proposalId);
  if (!found || found.proposal.appliedAt) return;
  const { proposal, message } = found;
  const profile = await readJobSearchProfile();
  let result: string | null = null;
  let destination: string | null = null;

  if (proposal.type === "opportunity") {
    const posting = proposal.data;
    const url = null;
    const saved = await saveOpportunity({
      url,
      portal: posting.portal,
      company: posting.company,
      title: posting.title,
      location: posting.location,
      workMode: posting.workMode,
      salaryText: posting.salaryText,
      description: posting.description || [posting.title, posting.company, posting.contactHandle].filter(Boolean).join("\n"),
      postedAt: null,
      deadlineAt: isoDate(posting.deadline),
    }, { requirements: posting.requirements, origin: "assistant", status: "saved" });
    await linkThread(message.threadId, { opportunityId: saved.id });
    result = saved.id;
    if (input.data.prepare) {
      const application = await createApplication({
        locale: profile.locale,
        company: posting.company || "—",
        role: posting.title || "—",
        sourceUrl: posting.contactHandle && /^https?:\/\//.test(posting.contactHandle) ? normalizeJobUrl(posting.contactHandle) : null,
        jobDescription: posting.description || posting.title,
        channel: posting.channel,
        portal: posting.portal,
        contactName: posting.contactName,
        contactEmail: posting.contactEmail,
        opportunityId: saved.id,
        origin: "assistant",
      });
      await linkThread(message.threadId, { applicationId: application.id });
      destination = `/admin/${locale}/jobs/applications/${application.id}`;
    }
  } else if (proposal.type === "requirements") {
    if (!message.thread.opportunityId) return;
    await setOpportunityRequirements(message.thread.opportunityId, proposal.data);
  } else if (proposal.type === "document") {
    if (!message.thread.applicationId) return;
    const common = { id: proposal.id, applicationId: message.thread.applicationId, locale: profile.locale, model: "assistant", source: "ASSISTANT" as const };
    const saved = proposal.data.kind === "message"
      ? await saveTextArtifact({ ...common, kind: "message", channel: proposal.data.channel, recipient: proposal.data.recipient, content: proposal.data.content }).catch(() => null)
      : await saveTextArtifact({ ...common, kind: "custom", purpose: proposal.data.purpose, content: proposal.data.content }).catch(() => null);
    if (!saved) return;
    result = saved.id;
  } else if (proposal.type === "status") {
    if (!message.thread.applicationId) return;
    const application = await getApplication(message.thread.applicationId);
    if (!application) return;
    const version = await updateApplication(application.id, application.updatedAt, { status: proposal.data.status }, "assistant");
    if (!version) return;
  }
  await markProposalApplied(input.data.messageId, input.data.proposalId, result);
  revalidatePath(`/admin/${locale}/jobs`, "layout");
  if (destination) redirect(destination);
}

export async function deleteThreadAction(formData: FormData) {
  if (!(await allowed())) return;
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  await deleteAssistantThread(id.data);
  const locale = localeOf(formData);
  revalidatePath(`/admin/${locale}/jobs/assistant`);
  redirect(`/admin/${locale}/jobs/assistant`);
}
