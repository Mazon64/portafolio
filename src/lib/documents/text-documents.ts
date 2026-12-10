import "server-only";

import { Locale, Prisma } from "@/generated/prisma/client";
import { createApplicationTextArtifact, getLatestAiContext } from "@/data/admin/documents";
import type { Locale as AppLocale } from "@/i18n/config";
import { generateStructured } from "@/lib/ai/structured";
import { getPrisma } from "@/lib/prisma";
import { requirementsSchema } from "@/lib/jobs/schemas";
import { createDocumentDraftProof, verifyDocumentDraftProof } from "./draft-proof";
import { documentSource, InvalidDocumentDraftError } from "./generate";
import {
  customArtifactSchema,
  customGenerationSchema,
  messageArtifactSchema,
  messageGenerationSchema,
  messageLimits,
  type CustomGeneration,
  type CustomPurpose,
  type MessageChannel,
  type MessageGeneration,
} from "./schemas";
import { createSourceHash } from "./source-hash";

// Messages and free-form documents for one application. Generated drafts are
// edited by the owner before saving; the assistant and MCP save through
// saveTextArtifact with their own content.

export type TextDocumentRequest =
  | { kind: "message"; channel: MessageChannel; purpose?: never }
  | { kind: "custom"; purpose: CustomPurpose; channel?: never };

export type TextDocumentDraft = {
  draftId: string;
  applicationId: string;
  locale: AppLocale;
  kind: "message" | "custom";
  channel: MessageChannel | null;
  purpose: CustomPurpose | null;
  instructions: string;
  sourceHash: string;
  model: string;
  proof: string;
  message: MessageGeneration | null;
  custom: CustomGeneration | null;
};

const databaseLocale: Record<AppLocale, Locale> = { es: Locale.ES, en: Locale.EN };

export class TextDocumentInvalidError extends Error {
  constructor() {
    super("Document content is invalid");
    this.name = "TextDocumentInvalidError";
  }
}

const messageResponseSchema = {
  type: "object",
  additionalProperties: false,
  required: ["subject", "greeting", "body", "closing"],
  properties: {
    subject: { type: "string", description: "Only for email; otherwise empty" },
    greeting: { type: "string" },
    body: { type: "string" },
    closing: { type: "string" },
  },
};

const customResponseSchema = {
  type: "object",
  additionalProperties: false,
  required: ["title", "recipient", "sections"],
  properties: {
    title: { type: "string" },
    recipient: { type: "string" },
    sections: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["heading", "paragraphs", "bullets"],
        properties: {
          heading: { type: "string" },
          paragraphs: { type: "array", items: { type: "string" } },
          bullets: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
};

const channelGuidance: Record<MessageChannel, string> = {
  linkedin_dm: "a LinkedIn direct message: conversational, two or three short paragraphs, no subject",
  instagram_dm: "an Instagram direct message replying to a hiring post: friendly, brief, no subject",
  whatsapp: "a WhatsApp message to a recruiter: brief and polite, no subject, no formatting",
  email: "an email body with a clear subject line, suitable to send with the CV link",
  other: "a short message for the channel described in the instructions",
};

const purposeGuidance: Record<CustomPurpose, string> = {
  motivation_letter: "a motivation letter structured in sections",
  screening_answers: "answers to the posting's screening questions, one section per question with the question as heading",
  proposal: "a short proposal or case response for the role, with context, approach and expected outcomes",
  one_pager: "a one-page profile summary tailored to the role",
  availability: "a statement of availability, location, work mode and salary expectations, using only what the owner supplied",
  other: "the document described in the instructions",
};

async function applicationSource(applicationId: string) {
  const application = await getPrisma().jobApplication.findUnique({
    where: { id: applicationId },
    select: {
      id: true,
      locale: true,
      company: true,
      role: true,
      sourceUrl: true,
      jobDescription: true,
      notes: true,
      contactName: true,
      opportunity: { select: { requirements: true } },
    },
  });
  if (!application) return null;
  const requirements = requirementsSchema.safeParse(application.opportunity?.requirements ?? []);
  return {
    application,
    target: {
      company: application.company,
      role: application.role,
      sourceUrl: application.sourceUrl,
      jobDescription: application.jobDescription,
      requirements: requirements.success ? requirements.data : [],
      contactName: application.contactName,
    },
  };
}

function proofValue(draft: Omit<TextDocumentDraft, "proof" | "message" | "custom">) {
  return {
    draftId: draft.draftId,
    applicationId: draft.applicationId,
    locale: draft.locale,
    kind: draft.kind,
    channel: draft.channel,
    purpose: draft.purpose,
    instructions: draft.instructions,
    sourceHash: draft.sourceHash,
    model: draft.model,
  };
}

export async function generateTextDocument(input: { applicationId: string; locale: AppLocale; instructions: string } & TextDocumentRequest): Promise<TextDocumentDraft | null> {
  const loaded = await applicationSource(input.applicationId);
  if (!loaded) return null;
  const [portfolio, context] = await Promise.all([documentSource(input.locale, "documents"), getLatestAiContext()]);
  const language = input.locale === "es" ? "Spanish" : "English";
  const source = {
    target: loaded.target,
    ownerInstructions: input.instructions,
    professionalContext: context?.professionalContext ?? "",
    personalContext: context?.personalContext ?? "",
    portfolio,
  };
  const shared = `Write in ${language}, in a natural, direct and restrained first-person voice. Use only documented facts from the portfolio and context; never invent experience, numbers or knowledge about the company beyond the posting. Follow the owner's instructions when they do not contradict these rules.`;
  let message: MessageGeneration | null = null;
  let custom: CustomGeneration | null = null;
  let model: string;
  if (input.kind === "message") {
    const limit = messageLimits[input.channel];
    const generated = await generateStructured({
      domain: "documents",
      instruction: `Write ${channelGuidance[input.channel]} to apply for or ask about the supplied opening. Keep the whole message under ${limit} characters. Mention the role, one or two concrete reasons the candidate fits and a clear next step. ${shared}`,
      source,
      responseSchema: messageResponseSchema,
      validator: messageGenerationSchema,
    });
    message = generated.content;
    model = generated.model;
  } else {
    const generated = await generateStructured({
      domain: "documents",
      instruction: `Write ${purposeGuidance[input.purpose]} for the supplied opening. Use headings only where they help; keep paragraphs short. ${shared}`,
      source,
      responseSchema: customResponseSchema,
      validator: customGenerationSchema,
    });
    custom = generated.content;
    model = generated.model;
  }
  const base = {
    draftId: crypto.randomUUID(),
    applicationId: input.applicationId,
    locale: input.locale,
    kind: input.kind,
    channel: input.kind === "message" ? input.channel : null,
    purpose: input.kind === "custom" ? input.purpose : null,
    instructions: input.instructions,
    sourceHash: createSourceHash(source),
    model,
  };
  return { ...base, proof: createDocumentDraftProof(proofValue(base)), message, custom };
}

const purposeTitles: Record<CustomPurpose, Record<AppLocale, string>> = {
  motivation_letter: { es: "Carta de motivación", en: "Motivation letter" },
  screening_answers: { es: "Respuestas de filtro", en: "Screening answers" },
  proposal: { es: "Propuesta", en: "Proposal" },
  one_pager: { es: "Resumen de una página", en: "One-pager" },
  availability: { es: "Disponibilidad y expectativas", en: "Availability and expectations" },
  other: { es: "Documento", en: "Document" },
};
const channelTitles: Record<MessageChannel, Record<AppLocale, string>> = {
  linkedin_dm: { es: "Mensaje de LinkedIn", en: "LinkedIn message" },
  instagram_dm: { es: "Mensaje de Instagram", en: "Instagram message" },
  whatsapp: { es: "Mensaje de WhatsApp", en: "WhatsApp message" },
  email: { es: "Correo", en: "Email" },
  other: { es: "Mensaje", en: "Message" },
};

// Validates and stores a message or custom document for an application.
export async function saveTextArtifact(input: {
  id?: string;
  applicationId: string;
  locale: AppLocale;
  sourceHash?: string;
  model: string;
  source: "USER" | "ASSISTANT" | "MCP";
} & ({ kind: "message"; channel: MessageChannel; recipient?: string | null; content: MessageGeneration } | { kind: "custom"; purpose: CustomPurpose; content: CustomGeneration })) {
  const loaded = await applicationSource(input.applicationId);
  if (!loaded) return null;
  const portfolio = await documentSource(input.locale, "documents");
  const name = portfolio.profile.fullName;
  const prefix = `${loaded.application.role} · ${loaded.application.company}`;
  let content: Prisma.InputJsonValue;
  let title: string;
  if (input.kind === "message") {
    const parsed = messageArtifactSchema.safeParse({ ...input.content, type: "message", locale: input.locale, channel: input.channel, recipient: input.recipient ?? loaded.application.contactName ?? null, name });
    if (!parsed.success || parsed.data.body.length > messageLimits[input.channel]) throw new TextDocumentInvalidError();
    content = parsed.data as Prisma.InputJsonValue;
    title = `${prefix} · ${channelTitles[input.channel][input.locale]}`;
  } else {
    const parsed = customArtifactSchema.safeParse({ ...input.content, type: "custom", locale: input.locale, purpose: input.purpose, name });
    if (!parsed.success) throw new TextDocumentInvalidError();
    content = parsed.data as Prisma.InputJsonValue;
    title = `${prefix} · ${parsed.data.title || purposeTitles[input.purpose][input.locale]}`;
  }
  return createApplicationTextArtifact({
    id: input.id ?? crypto.randomUUID(),
    applicationId: input.applicationId,
    kind: input.kind === "message" ? "MESSAGE" : "CUSTOM",
    locale: databaseLocale[input.locale],
    title: title.slice(0, 300),
    content,
    sourceHash: input.sourceHash ?? createSourceHash({ applicationId: input.applicationId, content }),
    model: input.model,
    source: input.source,
  });
}

// Saves an edited draft from the admin; the proof ties it to its application.
export async function saveTextDocumentDraft(draft: Omit<TextDocumentDraft, "message" | "custom"> & { recipient: string | null; message: MessageGeneration | null; custom: CustomGeneration | null }) {
  if (!verifyDocumentDraftProof(proofValue(draft), draft.proof)) throw new InvalidDocumentDraftError();
  const common = { id: draft.draftId, applicationId: draft.applicationId, locale: draft.locale, sourceHash: draft.sourceHash, model: draft.model, source: "USER" as const };
  if (draft.kind === "message" && draft.channel && draft.message) {
    return saveTextArtifact({ ...common, kind: "message", channel: draft.channel, recipient: draft.recipient, content: draft.message });
  }
  if (draft.kind === "custom" && draft.purpose && draft.custom) {
    return saveTextArtifact({ ...common, kind: "custom", purpose: draft.purpose, content: draft.custom });
  }
  throw new TextDocumentInvalidError();
}
