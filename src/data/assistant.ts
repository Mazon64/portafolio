import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/prisma";
import type { StoredProposal } from "@/lib/jobs/assistant";

export type AssistantThreadSummary = { id: string; title: string; updatedAt: string; applicationId: string | null; opportunityId: string | null };
export type AssistantMessageData = { id: string; role: "user" | "assistant"; content: string; attachmentIds: string[]; proposals: StoredProposal[]; createdAt: string };

export async function listAssistantThreads(): Promise<AssistantThreadSummary[]> {
  const rows = await getPrisma().jobAssistantThread.findMany({ orderBy: { updatedAt: "desc" }, take: 50, select: { id: true, title: true, updatedAt: true, applicationId: true, opportunityId: true } });
  return rows.map((row) => ({ ...row, updatedAt: row.updatedAt.toISOString() }));
}

export async function getAssistantThread(id: string) {
  const row = await getPrisma().jobAssistantThread.findUnique({
    where: { id },
    include: {
      messages: { orderBy: { createdAt: "asc" }, take: 200 },
      application: { select: { id: true, company: true, role: true } },
      opportunity: { select: { id: true, company: true, title: true } },
    },
  });
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    application: row.application,
    opportunity: row.opportunity,
    messages: row.messages.map((message): AssistantMessageData => ({
      id: message.id,
      role: message.role === "USER" ? "user" : "assistant",
      content: message.content,
      attachmentIds: message.attachmentIds,
      proposals: Array.isArray(message.proposals) ? (message.proposals as unknown as StoredProposal[]) : [],
      createdAt: message.createdAt.toISOString(),
    })),
  };
}

// Reuses the latest thread linked to the same application or opportunity.
export async function findOrCreateThread(input: { title: string; applicationId?: string | null; opportunityId?: string | null }) {
  const prisma = getPrisma();
  if (input.applicationId || input.opportunityId) {
    const existing = await prisma.jobAssistantThread.findFirst({
      where: input.applicationId ? { applicationId: input.applicationId } : { opportunityId: input.opportunityId },
      orderBy: { updatedAt: "desc" },
      select: { id: true },
    });
    if (existing) return existing.id;
  }
  const created = await prisma.jobAssistantThread.create({
    data: { title: input.title.slice(0, 120) || "—", applicationId: input.applicationId ?? null, opportunityId: input.opportunityId ?? null },
    select: { id: true },
  });
  return created.id;
}

export async function linkThread(id: string, data: { applicationId?: string; opportunityId?: string }) {
  await getPrisma().jobAssistantThread.updateMany({ where: { id }, data });
}

export async function deleteAssistantThread(id: string) {
  await getPrisma().jobAssistantThread.deleteMany({ where: { id } });
}

export async function getAssistantProposal(messageId: string, proposalId: string) {
  const message = await getPrisma().jobAssistantMessage.findUnique({ where: { id: messageId }, select: { id: true, threadId: true, proposals: true, thread: { select: { applicationId: true, opportunityId: true } } } });
  if (!message || !Array.isArray(message.proposals)) return null;
  const proposals = message.proposals as unknown as StoredProposal[];
  const proposal = proposals.find((item) => item.id === proposalId);
  return proposal ? { message, proposal, proposals } : null;
}

// Marks a proposal as applied; returns false when it was applied already.
export async function markProposalApplied(messageId: string, proposalId: string, result: string | null) {
  return getPrisma().$transaction(async (tx) => {
    const message = await tx.jobAssistantMessage.findUnique({ where: { id: messageId }, select: { proposals: true } });
    if (!message || !Array.isArray(message.proposals)) return false;
    const proposals = message.proposals as unknown as StoredProposal[];
    const target = proposals.find((item) => item.id === proposalId);
    if (!target || target.appliedAt) return false;
    const next = proposals.map((item) => (item.id === proposalId ? { ...item, appliedAt: new Date().toISOString(), result } : item));
    await tx.jobAssistantMessage.update({ where: { id: messageId }, data: { proposals: next as unknown as Prisma.InputJsonValue } });
    return true;
  });
}

export async function getAttachment(id: string) {
  return getPrisma().jobAttachment.findUnique({ where: { id }, select: { bytes: true, mimeType: true, hash: true } });
}
