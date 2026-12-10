import "server-only";

import {
  DocumentKind,
  DocumentStatus,
  Locale,
  Prisma,
} from "@/generated/prisma/client";
import { requireAdmin } from "@/lib/auth/authorization";
import { isDocumentSchemaUnavailable } from "@/data/generated-documents";
import { getPrisma } from "@/lib/prisma";
import { governanceEnabled, publicationVersion } from "@/data/project-disclosure";

function isSerializationConflict(error: unknown) {
  const code = (error as { code?: string })?.code;
  return code === "P2002" || code === "P2034";
}

async function withSerializationRetry<T>(operation: () => Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (attempt === 2 || !isSerializationConflict(error)) throw error;
    }
  }
  throw new Error("Unreachable serialization retry state");
}

export type AdminDocumentWorkspace = {
  schemaReady: boolean;
  filters: AdminDocumentFilters;
  history: {
    page: number;
    totalPages: number;
    totalItems: number;
  };
  context: {
    professionalContext: string;
    personalContext: string;
    createdAt: string;
  } | null;
  artifacts: Array<{
    id: string;
    kind: DocumentKind;
    locale: Locale;
    status: DocumentStatus;
    title: string;
    sourceHash: string;
    createdAt: string;
    publishedAt: string | null;
    application: { id: string; company: string; role: string } | null;
  }>;
};

export type AdminDocumentFilters = {
  kind?: DocumentKind;
  locale?: Locale;
  status?: DocumentStatus;
  query?: string;
};

const documentHistoryPageSize = 6;

export async function getAdminDocumentWorkspace(
  requestedPage = 1,
  filters: AdminDocumentFilters = {},
): Promise<AdminDocumentWorkspace> {
  await requireAdmin();
  try {
    const where: Prisma.DocumentArtifactWhereInput = {
      kind: filters.kind,
      locale: filters.locale,
      status: filters.status,
      ...(filters.query
        ? {
            OR: [
              { title: { contains: filters.query, mode: "insensitive" } },
              {
                application: {
                  is: {
                    OR: [
                      { company: { contains: filters.query, mode: "insensitive" } },
                      { role: { contains: filters.query, mode: "insensitive" } },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    };
    const [context, totalItems] = await Promise.all([
      getPrisma().aiContext.findFirst({ orderBy: [{ createdAt: "desc" }, { id: "desc" }] }),
      getPrisma().documentArtifact.count({ where }),
    ]);
    const totalPages = Math.max(1, Math.ceil(totalItems / documentHistoryPageSize));
    const page = Math.min(Math.max(1, Math.floor(requestedPage)), totalPages);
    const artifacts = await getPrisma().documentArtifact.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * documentHistoryPageSize,
      take: documentHistoryPageSize,
      include: { application: { select: { id: true, company: true, role: true } } },
    });
    return {
      schemaReady: true,
      filters,
      history: { page, totalPages, totalItems },
      context: context
        ? {
            professionalContext: context.professionalContext,
            personalContext: context.personalContext,
            createdAt: context.createdAt.toISOString(),
          }
        : null,
      artifacts: artifacts.map((artifact) => ({
        id: artifact.id,
        kind: artifact.kind,
        locale: artifact.locale,
        status: artifact.status,
        title: artifact.title,
        sourceHash: artifact.sourceHash,
        createdAt: artifact.createdAt.toISOString(),
        publishedAt: artifact.publishedAt?.toISOString() ?? null,
        application: artifact.application,
      })),
    };
  } catch (error) {
    if (isDocumentSchemaUnavailable(error)) {
      return {
        schemaReady: false,
        filters,
        history: { page: 1, totalPages: 1, totalItems: 0 },
        context: null,
        artifacts: [],
      };
    }
    throw error;
  }
}

export async function deleteDocumentArtifact(
  id: string,
  expected: { status: DocumentStatus; publishedAt: string | null },
) {
  await requireAdmin();
  return withSerializationRetry(() =>
    getPrisma().$transaction(
      async (tx) => {
        const artifact = await tx.documentArtifact.findUnique({
          where: { id },
          select: { applicationId: true, kind: true, status: true, publishedAt: true },
        });
        if (
          !artifact || artifact.status !== expected.status ||
          (artifact.publishedAt?.toISOString() ?? null) !== expected.publishedAt
        ) return null;

        await tx.documentArtifact.delete({ where: { id } });
        if (artifact.applicationId) {
          // Only a bare document request goes with its last document; an
          // application tracked in Job search keeps its timeline.
          await tx.jobApplication.deleteMany({
            where: { id: artifact.applicationId, artifacts: { none: {} }, opportunityId: null, events: { none: {} } },
          });
        }
        return { kind: artifact.kind, status: artifact.status };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    ),
  );
}

export async function getLatestAiContext() {
  await requireAdmin();
  return getPrisma().aiContext.findFirst({ orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
}

export async function saveAiContext(
  professionalContext: string,
  personalContext: string,
) {
  await requireAdmin();
  return withSerializationRetry(() => getPrisma().$transaction(async (tx) => {
    const current = await tx.aiContext.findFirst({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true },
    });
    const data = { professionalContext, personalContext, createdAt: new Date() };
    return current
      ? tx.aiContext.update({ where: { id: current.id }, data, select: { id: true } })
      : tx.aiContext.create({ data, select: { id: true } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }));
}

export async function createPublicCvDraft(input: {
  publicationVersion?: string;
  id: string;
  locale: Locale;
  title: string;
  content: Prisma.InputJsonValue;
  sourceHash: string;
  model: string;
}) {
  await requireAdmin();
  const existing = await getPrisma().documentArtifact.findUnique({
    where: { id: input.id },
    select: { id: true, kind: true, locale: true, sourceHash: true, model: true },
  });
  if (existing) {
    if (
      existing.kind === DocumentKind.PUBLIC_CV &&
      existing.locale === input.locale &&
      existing.sourceHash === input.sourceHash &&
      existing.model === input.model
    ) return { id: existing.id };
    throw new Error("Draft identifier is already in use");
  }
  try {
    return await withSerializationRetry(() =>
      getPrisma().$transaction(
        async (tx) => {
          if (governanceEnabled() && input.publicationVersion !== await publicationVersion(tx)) throw new Error("Publication changed");
          return tx.documentArtifact.create({
            data: {
              ...input,
              kind: DocumentKind.PUBLIC_CV,
            },
            select: { id: true },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      ),
    );
  } catch (error) {
    if (isSerializationConflict(error)) {
      const saved = await getPrisma().documentArtifact.findUnique({
        where: { id: input.id },
        select: { id: true, kind: true, locale: true, sourceHash: true, model: true },
      });
      if (
        saved?.kind === DocumentKind.PUBLIC_CV &&
        saved.locale === input.locale &&
        saved.sourceHash === input.sourceHash &&
        saved.model === input.model
      ) return { id: saved.id };
    }
    throw error;
  }
}

export async function createApplicationArtifacts(input: {
  publicationVersion?: string;
  id: string;
  locale: Locale;
  company: string;
  role: string;
  sourceUrl: string | null;
  jobDescription: string;
  notes: string | null;
  sourceHash: string;
  model: string;
  atsTitle: string;
  atsContent: Prisma.InputJsonValue;
  coverTitle: string;
  coverContent: Prisma.InputJsonValue;
  // Attach to an application tracked in Job search instead of creating one.
  applicationId?: string | null;
}) {
  await requireAdmin();
  if (input.applicationId) return attachApplicationArtifacts({ ...input, applicationId: input.applicationId });
  const existing = await getPrisma().jobApplication.findUnique({
    where: { id: input.id },
    select: {
      id: true,
      locale: true,
      company: true,
      role: true,
      sourceUrl: true,
      jobDescription: true,
      notes: true,
    },
  });
  if (existing) {
    if (
      existing.locale === input.locale &&
      existing.company === input.company &&
      existing.role === input.role &&
      existing.sourceUrl === input.sourceUrl &&
      existing.jobDescription === input.jobDescription &&
      existing.notes === input.notes
    ) return { id: existing.id };
    throw new Error("Draft identifier is already in use");
  }
  try {
    return await withSerializationRetry(() => getPrisma().$transaction(async (tx) => {
    if (governanceEnabled() && input.publicationVersion !== await publicationVersion(tx)) throw new Error("Publication changed");
    const application = await tx.jobApplication.create({
      data: {
        id: input.id,
        locale: input.locale,
        company: input.company,
        role: input.role,
        sourceUrl: input.sourceUrl,
        jobDescription: input.jobDescription,
        notes: input.notes,
      },
      select: { id: true },
    });
    await tx.documentArtifact.createMany({
      data: [
        {
          applicationId: application.id,
          kind: DocumentKind.ATS_CV,
          publicationVersion: input.publicationVersion,
          locale: input.locale,
          title: input.atsTitle,
          content: input.atsContent,
          sourceHash: input.sourceHash,
          model: input.model,
        },
        {
          applicationId: application.id,
          kind: DocumentKind.COVER_LETTER,
          publicationVersion: input.publicationVersion,
          locale: input.locale,
          title: input.coverTitle,
          content: input.coverContent,
          sourceHash: input.sourceHash,
          model: input.model,
        },
      ],
    });
    return application;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }));
  } catch (error) {
    if (isSerializationConflict(error)) {
      const saved = await getPrisma().jobApplication.findUnique({
        where: { id: input.id },
        select: {
          id: true,
          locale: true,
          company: true,
          role: true,
          sourceUrl: true,
          jobDescription: true,
          notes: true,
        },
      });
      if (
        saved?.locale === input.locale &&
        saved.company === input.company &&
        saved.role === input.role &&
        saved.sourceUrl === input.sourceUrl &&
        saved.jobDescription === input.jobDescription &&
        saved.notes === input.notes
      ) return { id: saved.id };
    }
    throw error;
  }
}

export class ApplicationNotFoundError extends Error {
  constructor() {
    super("Application not found");
    this.name = "ApplicationNotFoundError";
  }
}

// The ATS CV takes the draft identifier, so saving the same draft twice is a no-op.
export async function attachApplicationArtifacts(input: Parameters<typeof createApplicationArtifacts>[0] & { applicationId: string; source?: "USER" | "MCP" }) {
  try {
    return await withSerializationRetry(() => getPrisma().$transaction(async (tx) => {
      if (governanceEnabled() && input.publicationVersion !== await publicationVersion(tx)) throw new Error("Publication changed");
      const application = await tx.jobApplication.findUnique({ where: { id: input.applicationId }, select: { id: true } });
      if (!application) throw new ApplicationNotFoundError();
      await tx.documentArtifact.create({
        data: { id: input.id, applicationId: application.id, kind: DocumentKind.ATS_CV, publicationVersion: input.publicationVersion, locale: input.locale, title: input.atsTitle, content: input.atsContent, sourceHash: input.sourceHash, model: input.model },
      });
      await tx.documentArtifact.create({
        data: { applicationId: application.id, kind: DocumentKind.COVER_LETTER, publicationVersion: input.publicationVersion, locale: input.locale, title: input.coverTitle, content: input.coverContent, sourceHash: input.sourceHash, model: input.model },
      });
      await tx.jobApplicationEvent.create({
        data: { applicationId: application.id, kind: "DOCUMENT_ADDED", source: input.source ?? "USER", data: { documents: [input.atsTitle, input.coverTitle] } },
      });
      await tx.jobApplication.update({ where: { id: application.id }, data: { updatedAt: new Date() } });
      return application;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }));
  } catch (error) {
    if (isSerializationConflict(error)) {
      const saved = await getPrisma().documentArtifact.findUnique({ where: { id: input.id }, select: { applicationId: true } });
      if (saved?.applicationId === input.applicationId) return { id: input.applicationId };
    }
    throw error;
  }
}

// Message or free-form document for an application. The draft identifier
// becomes the artifact identifier, which makes a repeated save harmless.
export async function createApplicationTextArtifact(input: {
  id: string;
  applicationId: string;
  kind: "MESSAGE" | "CUSTOM";
  locale: Locale;
  title: string;
  content: Prisma.InputJsonValue;
  sourceHash: string;
  model: string;
  source: "USER" | "ASSISTANT" | "MCP";
}) {
  try {
    return await getPrisma().$transaction(async (tx) => {
      const application = await tx.jobApplication.findUnique({ where: { id: input.applicationId }, select: { id: true } });
      if (!application) throw new ApplicationNotFoundError();
      const artifact = await tx.documentArtifact.create({
        data: { id: input.id, applicationId: application.id, kind: input.kind, locale: input.locale, title: input.title, content: input.content, sourceHash: input.sourceHash, model: input.model },
        select: { id: true },
      });
      await tx.jobApplicationEvent.create({ data: { applicationId: application.id, kind: "DOCUMENT_ADDED", source: input.source, data: { documents: [input.title], artifactId: artifact.id } } });
      await tx.jobApplication.update({ where: { id: application.id }, data: { updatedAt: new Date() } });
      return artifact;
    });
  } catch (error) {
    if ((error as { code?: string })?.code === "P2002") {
      const saved = await getPrisma().documentArtifact.findUnique({ where: { id: input.id }, select: { id: true, applicationId: true } });
      if (saved?.applicationId === input.applicationId) return { id: saved.id };
    }
    throw error;
  }
}

export async function publishPublicCvArtifact(id: string) {
  await requireAdmin();
  return getPrisma().$transaction(async (tx) => {
    const artifact = await tx.documentArtifact.findUnique({
      where: { id },
      select: { kind: true, locale: true, status: true, ...(governanceEnabled() ? { publicationVersion: true } : {}) },
    });
    if (
      !artifact ||
      artifact.kind !== DocumentKind.PUBLIC_CV ||
      artifact.status !== DocumentStatus.DRAFT
    ) return false;

    if (governanceEnabled() && artifact.publicationVersion !== await publicationVersion(tx)) return false;
    await tx.documentArtifact.updateMany({
      where: {
        kind: DocumentKind.PUBLIC_CV,
        locale: artifact.locale,
        status: DocumentStatus.PUBLISHED,
        id: { not: id },
      },
      data: { status: DocumentStatus.ARCHIVED },
    });
    const result = await tx.documentArtifact.updateMany({
      where: {
        id,
        kind: DocumentKind.PUBLIC_CV,
        status: DocumentStatus.DRAFT,
      },
      data: {
        status: DocumentStatus.PUBLISHED,
        publishedAt: new Date(),
      },
    });
    if (result.count !== 1) {
      throw new Error("Public CV draft changed during publication");
    }
    return true;
  });
}

export async function getAdminDocumentArtifact(id: string) {
  await requireAdmin();
  try {
    const artifact = await getPrisma().documentArtifact.findUnique({ where: { id } });
    if (artifact && governanceEnabled() && artifact.publicationVersion !== await publicationVersion()) return null;
    return artifact;
  } catch (error) {
    if (isDocumentSchemaUnavailable(error)) return null;
    throw error;
  }
}
