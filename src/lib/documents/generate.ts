import "server-only";

import { DocumentKind, Locale, Prisma } from "@/generated/prisma/client";
import type { Locale as AppLocale } from "@/i18n/config";
import { getCvContent, getDocumentSourceContent } from "@/data/portfolio";
import { governanceEnabled } from "@/data/project-disclosure";
import {
  createApplicationArtifacts,
  createPublicCvDraft,
  getLatestAiContext,
} from "@/data/admin/documents";
import { formatDateRange } from "@/lib/format-date-range";
import { createDocumentDraftProof, verifyDocumentDraftProof } from "./draft-proof";
import { generateStructured as generateStructuredDocument } from "@/lib/ai/structured";
import {
  atsArtifactSchema,
  atsGenerationSchema,
  coverLetterArtifactSchema,
  coverLetterGenerationSchema,
  publicCvArtifactSchema,
  publicCvGenerationSchema,
} from "./schemas";
import type {
  AtsGeneration,
  CoverLetterGeneration,
  PublicCvGeneration,
} from "./schemas";
import { createSourceHash } from "./source-hash";

const databaseLocale: Record<AppLocale, Locale> = { es: Locale.ES, en: Locale.EN };

const publicCvResponseSchema = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "experience", "projects"],
  properties: {
    summary: { type: "string" },
    experience: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["slug", "description"],
        properties: { slug: { type: "string" }, description: { type: "string" } },
      },
    },
    projects: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["slug", "summary"],
        properties: { slug: { type: "string" }, summary: { type: "string" } },
      },
    },
  },
};

const atsResponseSchema = {
  type: "object",
  additionalProperties: false,
  required: ["headline", "summary", "skills", "experience", "projects"],
  properties: {
    headline: { type: "string" },
    summary: { type: "string" },
    skills: { type: "array", items: { type: "string" } },
    experience: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["slug", "bullets"],
        properties: {
          slug: { type: "string" },
          bullets: { type: "array", items: { type: "string" } },
        },
      },
    },
    projects: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["slug", "bullets"],
        properties: {
          slug: { type: "string" },
          bullets: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
};

const coverResponseSchema = {
  type: "object",
  additionalProperties: false,
  required: ["subject", "salutation", "paragraphs", "closing"],
  properties: {
    subject: { type: "string" },
    salutation: { type: "string" },
    paragraphs: { type: "array", items: { type: "string" } },
    closing: { type: "string" },
  },
};

function requireMatchingSlugs(
  expected: string[],
  generated: Array<{ slug: string }>,
) {
  const actual = generated.map(({ slug }) => slug);
  if (
    expected.length !== actual.length ||
    expected.some((slug) => !actual.includes(slug)) ||
    new Set(actual).size !== actual.length
  ) {
    throw new Error("Generated document does not match source records");
  }
}

export type PublicCvDraft = {
  draftId: string;
  locale: AppLocale;
  sourceHash: string;
  model: string;
  proof: string;
  content: PublicCvGeneration;
  experienceLabels: Array<{ slug: string; label: string }>;
  projectLabels: Array<{ slug: string; label: string }>;
};

export type ApplicationDocumentInput = {
  locale: AppLocale;
  company: string;
  role: string;
  sourceUrl: string | null;
  jobDescription: string;
  notes: string | null;
  // Set when the documents belong to an application tracked in Job search.
  applicationId?: string | null;
};

// Fixed key order so the proof does not depend on how the caller built the object.
function applicationProofValue(draftId: string, application: ApplicationDocumentInput, sourceHash: string, model: string) {
  return {
    draftId,
    application: {
      locale: application.locale,
      company: application.company,
      role: application.role,
      sourceUrl: application.sourceUrl,
      jobDescription: application.jobDescription,
      notes: application.notes,
      applicationId: application.applicationId ?? null,
    },
    sourceHash,
    model,
  };
}

export type ApplicationDocumentsDraft = {
  draftId: string;
  application: ApplicationDocumentInput;
  sourceHash: string;
  model: string;
  proof: string;
  ats: AtsGeneration;
  cover: CoverLetterGeneration;
  experienceLabels: Array<{ slug: string; label: string }>;
  projectLabels: Array<{ slug: string; label: string }>;
  skillLabels: Array<{ slug: string; label: string }>;
};

export class DocumentSourceConflictError extends Error {
  constructor() {
    super("Document sources changed before the draft was saved");
    this.name = "DocumentSourceConflictError";
  }
}

export function documentSource(locale: AppLocale, surface: "cv" | "documents") {
  return governanceEnabled() ? getDocumentSourceContent(locale, surface) : getCvContent(locale);
}

const projectAttributionInstruction = " Project capabilities describe the overall product, not necessarily the candidate's work. Attribute personal achievements only to explicit participation facts or individual contribution evidence. If ownership or participation is unspecified, describe the project neutrally without claiming sole authorship, leadership or responsibility for all features. Never turn a fork's imported history into personal accomplishments.";

export class InvalidDocumentDraftError extends Error {
  constructor() {
    super("Document draft proof is invalid");
    this.name = "InvalidDocumentDraftError";
  }
}

export async function generatePublicCvDraft(locale: AppLocale): Promise<PublicCvDraft> {
  const [portfolio, context] = await Promise.all([documentSource(locale, "cv"), getLatestAiContext()]);
  const source = {
    locale,
    professionalContext: context?.professionalContext ?? "",
    portfolio,
  };
  const generated = await generateStructuredDocument({
    instruction:
      (locale === "es"
        ? "Redacta un CV público profesional en español, con lenguaje natural, directo y conciso. Usa la primera persona con moderación y varía la estructura para no repetir «yo». Conserva exactamente cada slug y sintetiza únicamente hechos verificables del portafolio. Evita elogios genéricos, clichés, grandilocuencia y descripciones mecánicas."
        : "Write a professional public CV in natural, direct, concise English. Use the first person sparingly and vary sentence structure instead of repeatedly starting with “I.” Preserve every slug exactly and summarize only verifiable portfolio facts. Avoid generic praise, clichés, inflated language, and mechanical narration.") + projectAttributionInstruction,
    source,
    responseSchema: publicCvResponseSchema,
    validator: publicCvGenerationSchema,
  });
  requireMatchingSlugs(
    portfolio.experience.map(({ slug }) => slug),
    generated.content.experience,
  );
  requireMatchingSlugs(
    portfolio.projects.map(({ slug }) => slug),
    generated.content.projects,
  );

  const draftId = crypto.randomUUID();
  const sourceHash = createSourceHash({
    portfolio,
    professionalContext: context?.professionalContext ?? "",
  });
  const proofValue = { draftId, locale, sourceHash, model: generated.model };
  return {
    ...proofValue,
    proof: createDocumentDraftProof(proofValue),
    locale,
    content: generated.content,
    experienceLabels: portfolio.experience.map((item) => ({
      slug: item.slug,
      label: `${item.role} · ${item.company}`,
    })),
    projectLabels: portfolio.projects.map((item) => ({ slug: item.slug, label: item.name })),
  };
}

export async function savePublicCvDraft(
  input: Omit<PublicCvDraft, "experienceLabels" | "projectLabels">,
) {
  const proofValue = {
    draftId: input.draftId,
    locale: input.locale,
    sourceHash: input.sourceHash,
    model: input.model,
  };
  if (!verifyDocumentDraftProof(proofValue, input.proof)) {
    throw new InvalidDocumentDraftError();
  }
  const [portfolio, context] = await Promise.all([
    documentSource(input.locale, "cv"),
    getLatestAiContext(),
  ]);
  const sourceHash = createSourceHash({
    portfolio,
    professionalContext: context?.professionalContext ?? "",
  });
  if (sourceHash !== input.sourceHash) {
    throw new DocumentSourceConflictError();
  }
  const content = publicCvGenerationSchema.parse(input.content);
  requireMatchingSlugs(
    portfolio.experience.map(({ slug }) => slug),
    content.experience,
  );
  requireMatchingSlugs(
    portfolio.projects.map(({ slug }) => slug),
    content.projects,
  );
  const descriptions = new Map(
    content.experience.map(({ slug, description }) => [slug, description]),
  );
  const summaries = new Map(content.projects.map(({ slug, summary }) => [slug, summary]));
  const artifact = publicCvArtifactSchema.parse({
    type: "public_cv",
    portfolio: {
      ...portfolio,
      profile: { ...portfolio.profile, longBio: content.summary },
      experience: portfolio.experience.map((item) => ({
        ...item,
        description: descriptions.get(item.slug),
      })),
      projects: portfolio.projects.map((item) => ({
        ...item,
        summary: summaries.get(item.slug),
      })),
    },
  });
  return createPublicCvDraft({
    publicationVersion: portfolio.publicationVersion,
    id: input.draftId,
    locale: databaseLocale[input.locale],
    title: input.locale === "es" ? "CV público" : "Public CV",
    content: artifact as Prisma.InputJsonValue,
    sourceHash,
    model: input.model,
  });
}

export async function generateApplicationDocuments(
  input: ApplicationDocumentInput,
): Promise<ApplicationDocumentsDraft> {
  const [portfolio, context] = await Promise.all([
    documentSource(input.locale, "documents"),
    getLatestAiContext(),
  ]);
  const sharedSource = {
    target: {
      company: input.company,
      role: input.role,
      sourceUrl: input.sourceUrl,
      jobDescription: input.jobDescription,
    },
    requestNotes: input.notes,
    professionalContext: context?.professionalContext ?? "",
    portfolio,
  };
  const language = input.locale === "es" ? "Spanish" : "English";
  const [atsGenerated, coverGenerated] = await Promise.all([
    generateStructuredDocument({
      instruction: `Create a one-column ATS CV tailored to the supplied vacancy in ${language}. Use natural, concise, professional language and prioritize relevant documented facts without embellishment. Keep the headline direct. Write the summary in restrained first person without repeated first-person openings. Start bullets with precise action verbs and omit first-person pronouns. Preserve every experience and project slug exactly. Return skills only as slugs present in the portfolio.${projectAttributionInstruction}`,
      source: sharedSource,
      responseSchema: atsResponseSchema,
      validator: atsGenerationSchema,
    }),
    generateStructuredDocument({
      instruction: `Write a concise, natural cover letter for the supplied vacancy in ${language}. Use a restrained first-person voice with varied sentence openings. Connect only documented experience to specific role needs. Avoid generic enthusiasm, clichés, flattery, inflated claims, and formulaic narration. Do not claim knowledge of the company beyond the supplied vacancy.${projectAttributionInstruction}`,
      source: {
        ...sharedSource,
        personalContext: context?.personalContext ?? "",
      },
      responseSchema: coverResponseSchema,
      validator: coverLetterGenerationSchema,
    }),
  ]);
  requireMatchingSlugs(
    portfolio.experience.map(({ slug }) => slug),
    atsGenerated.content.experience,
  );
  const canonicalSkills = new Map(
    portfolio.skillCategories.flatMap((category) =>
      category.skills.map((skill) => [skill.slug, skill.name] as const),
    ),
  );
  if (
    new Set(atsGenerated.content.skills).size !== atsGenerated.content.skills.length ||
    atsGenerated.content.skills.some((slug) => !canonicalSkills.has(slug))
  ) {
    throw new Error("Generated document contains unknown skills");
  }
  requireMatchingSlugs(
    portfolio.projects.map(({ slug }) => slug),
    atsGenerated.content.projects,
  );

  const sourceHash = createSourceHash({
    ...sharedSource,
    personalContext: context?.personalContext ?? "",
  });
  const draftId = crypto.randomUUID();
  const proofValue = applicationProofValue(draftId, input, sourceHash, atsGenerated.model);
  return {
    draftId,
    sourceHash,
    model: atsGenerated.model,
    proof: createDocumentDraftProof(proofValue),
    application: { ...input, applicationId: input.applicationId ?? null },
    ats: atsGenerated.content,
    cover: coverGenerated.content,
    experienceLabels: portfolio.experience.map((item) => ({
      slug: item.slug,
      label: `${item.role} · ${item.company}`,
    })),
    projectLabels: portfolio.projects.map((item) => ({ slug: item.slug, label: item.name })),
    skillLabels: [...canonicalSkills].map(([slug, label]) => ({ slug, label })),
  };
}

export async function saveApplicationDocuments(
  input: Omit<ApplicationDocumentsDraft, "experienceLabels" | "projectLabels" | "skillLabels">,
) {
  const proofValue = applicationProofValue(input.draftId, input.application, input.sourceHash, input.model);
  if (!verifyDocumentDraftProof(proofValue, input.proof)) {
    throw new InvalidDocumentDraftError();
  }
  const [portfolio, context] = await Promise.all([
    documentSource(input.application.locale, "documents"),
    getLatestAiContext(),
  ]);
  const sharedSource = {
    target: {
      company: input.application.company,
      role: input.application.role,
      sourceUrl: input.application.sourceUrl,
      jobDescription: input.application.jobDescription,
    },
    requestNotes: input.application.notes,
    professionalContext: context?.professionalContext ?? "",
    portfolio,
  };
  const sourceHash = createSourceHash({
    ...sharedSource,
    personalContext: context?.personalContext ?? "",
  });
  if (sourceHash !== input.sourceHash) {
    throw new DocumentSourceConflictError();
  }
  const artifacts = buildApplicationArtifacts(portfolio, input.application, input.ats, input.cover);
  return createApplicationArtifacts({
    publicationVersion: portfolio.publicationVersion,
    id: input.draftId,
    ...input.application,
    applicationId: input.application.applicationId ?? null,
    locale: databaseLocale[input.application.locale],
    sourceHash,
    model: input.model,
    ...artifacts,
  });
}

// Validates generated CV and letter content against the canonical portfolio and
// builds the stored artifacts. Shared by the admin editor and the MCP endpoint.
export function buildApplicationArtifacts(
  portfolio: Awaited<ReturnType<typeof documentSource>>,
  application: Pick<ApplicationDocumentInput, "locale" | "company" | "role">,
  atsInput: AtsGeneration,
  coverInput: CoverLetterGeneration,
) {
  const input = { application };
  const atsContent = atsGenerationSchema.parse(atsInput);
  const coverContent = coverLetterGenerationSchema.parse(coverInput);
  requireMatchingSlugs(
    portfolio.experience.map(({ slug }) => slug),
    atsContent.experience,
  );
  requireMatchingSlugs(
    portfolio.projects.map(({ slug }) => slug),
    atsContent.projects,
  );
  const canonicalSkills = new Map(
    portfolio.skillCategories.flatMap((category) =>
      category.skills.map((skill) => [skill.slug, skill.name] as const),
    ),
  );
  if (
    new Set(atsContent.skills).size !== atsContent.skills.length ||
    atsContent.skills.some((slug) => !canonicalSkills.has(slug))
  ) {
    throw new Error("Generated document contains unknown skills");
  }
  const experienceBullets = new Map(
    atsContent.experience.map(({ slug, bullets }) => [slug, bullets]),
  );
  const projectBullets = new Map(
    atsContent.projects.map(({ slug, bullets }) => [slug, bullets]),
  );
  const ats = atsArtifactSchema.parse({
    type: "ats_cv",
    locale: input.application.locale,
    name: portfolio.profile.fullName,
    headline: atsContent.headline,
    contact: [portfolio.profile.email, ...portfolio.profile.socialLinks.map(({ url }) => url)].filter(
      (value): value is string => Boolean(value),
    ),
    summary: atsContent.summary,
    skills: atsContent.skills.map((slug) => canonicalSkills.get(slug)),
    experience: portfolio.experience.map((item) => ({
      title: item.role,
      subtitle: item.company,
      period: formatDateRange(item.startDate, item.endDate, input.application.locale),
      bullets: experienceBullets.get(item.slug),
    })),
    education: portfolio.education.map((item) => ({
      title: item.degree,
      subtitle: item.institution,
      period: formatDateRange(item.startDate, item.endDate, input.application.locale),
      bullets: [],
    })),
    projects: portfolio.projects.map((item) => ({
      title: item.name,
      subtitle: item.techStack.join(" · ") || item.name,
      period: "-",
      bullets: projectBullets.get(item.slug),
    })),
  });
  const cover = coverLetterArtifactSchema.parse({
    type: "cover_letter",
    locale: input.application.locale,
    ...coverContent,
    name: portfolio.profile.fullName,
  });
  return {
    atsTitle: `${input.application.role} · ${input.application.company} · ${input.application.locale === "es" ? "CV ATS" : "ATS CV"}`,
    atsContent: ats as Prisma.InputJsonValue,
    coverTitle: `${input.application.role} · ${input.application.company} · ${input.application.locale === "es" ? "Carta" : "Cover letter"}`,
    coverContent: cover as Prisma.InputJsonValue,
  };
}

export { DocumentKind };
