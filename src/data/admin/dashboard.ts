import "server-only";

import { isCmsWriteEnabled } from "@/config/env";
import { DocumentKind, DocumentStatus, Locale } from "@/generated/prisma/client";
import { getCvContent } from "@/data/portfolio";
import { anyAiProviderConfigured } from "@/lib/ai/providers";
import { requireAdmin } from "@/lib/auth/authorization";
import { createSourceHash } from "@/lib/documents/source-hash";
import { getPrisma } from "@/lib/prisma";

export type SetupStep = "profile" | "photo" | "social" | "experience" | "projects" | "appearance" | "cv";
export type DashboardSummary = {
  setup: Array<{ step: SetupStep; done: boolean; path: string }>;
  attention: { staleDocuments: number; syncErrors: number; readOnly: boolean; missingAi: boolean };
};

// Optional tables (pending migrations) must not break the dashboard.
const optional = <T,>(promise: Promise<T>, fallback: T) => promise.catch(() => fallback);

export async function getDashboardSummary(): Promise<DashboardSummary> {
  await requireAdmin();
  const prisma = getPrisma();
  const [profile, socialLinks, experiences, projects, settings, publishedCvs, latestJobs, context] = await Promise.all([
    prisma.profile.findUnique({ where: { slug: "main-profile" }, select: { fullName: true, updatedAt: true, translations: { select: { title: true, longBio: true } } } }),
    prisma.socialLink.count({ where: { profile: { slug: "main-profile" } } }),
    prisma.experience.count(),
    prisma.project.count({ where: { showOnPortfolio: true } }),
    optional(prisma.siteSettings.findUnique({ where: { key: "main" }, select: { photoMediaId: true, _count: { select: { translations: true } } } }), null),
    prisma.documentArtifact.findMany({
      where: { kind: DocumentKind.PUBLIC_CV, status: DocumentStatus.PUBLISHED },
      select: { locale: true, sourceHash: true },
    }),
    prisma.projectSyncJob.findMany({ distinct: ["projectId"], orderBy: [{ projectId: "asc" }, { createdAt: "desc" }], select: { status: true } }),
    prisma.aiContext.findFirst({ orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { professionalContext: true } }),
  ]);

  let staleDocuments = 0;
  if (publishedCvs.length) {
    const professionalContext = context?.professionalContext ?? "";
    const [es, en] = await Promise.all([getCvContent("es"), getCvContent("en")]);
    const current = { [Locale.ES]: createSourceHash({ portfolio: es, professionalContext }), [Locale.EN]: createSourceHash({ portfolio: en, professionalContext }) };
    staleDocuments = publishedCvs.filter((artifact) => artifact.sourceHash !== current[artifact.locale]).length;
  }

  // A starter profile (seeded with the epoch as its version) counts once saved.
  const profileDone = Boolean(profile && profile.updatedAt.getTime() > 0) && Boolean(profile?.fullName.trim()) && (profile?.translations.length ?? 0) >= 2 && Boolean(profile?.translations.every((item) => item.title.trim() && item.longBio.trim()));
  return {
    setup: [
      { step: "profile", done: profileDone, path: `/profile` },
      { step: "photo", done: Boolean(settings?.photoMediaId), path: `/profile#photo` },
      { step: "social", done: socialLinks > 0, path: `/profile#links` },
      { step: "experience", done: experiences > 0, path: `/experience` },
      { step: "projects", done: projects > 0, path: `/projects` },
      { step: "appearance", done: (settings?._count.translations ?? 0) > 0, path: `/site` },
      { step: "cv", done: publishedCvs.length > 0, path: `/documents` },
    ],
    attention: {
      staleDocuments,
      syncErrors: latestJobs.filter((job) => job.status === "FAILED").length,
      readOnly: !isCmsWriteEnabled(),
      missingAi: !(await anyAiProviderConfigured()),
    },
  };
}
