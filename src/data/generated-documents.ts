import "server-only";

import { unstable_cache } from "next/cache";
import { connection } from "next/server";

import { DocumentKind, DocumentStatus, Locale } from "@/generated/prisma/client";
import type { Locale as AppLocale } from "@/i18n/config";
import { getPrisma } from "@/lib/prisma";
import { publicCvArtifactSchema } from "@/lib/documents/schemas";
import type { PortfolioDto } from "./portfolio.types";
import { applyProjectDisclosure, publicationVersion } from "./project-disclosure";

const databaseLocale: Record<AppLocale, Locale> = { es: Locale.ES, en: Locale.EN };

export function isDocumentSchemaUnavailable(error: unknown): boolean {
  return (error as { code?: string })?.code === "P2021";
}

async function queryPublishedGeneratedCv(locale: AppLocale, version: string): Promise<PortfolioDto | null> {
  try {
    const artifact = await getPrisma().documentArtifact.findFirst({
      where: {
        kind: DocumentKind.PUBLIC_CV,
        locale: databaseLocale[locale],
        status: DocumentStatus.PUBLISHED,
      },
      orderBy: { publishedAt: "desc" },
       select: { content: true, publicationVersion: true },
    });
    if (!artifact) return null;
    if (artifact.publicationVersion !== version) return null;
    const portfolio = await applyProjectDisclosure(publicCvArtifactSchema.parse(artifact.content).portfolio, locale, "cv");
    if (version !== await publicationVersion()) throw new Error("Publication changed");
    return portfolio;
  } catch (error) {
    if (isDocumentSchemaUnavailable(error)) return null;
    throw error;
  }
}

// The live privacy version is part of the key, as in the portfolio content.
const getCachedGeneratedCv = unstable_cache(queryPublishedGeneratedCv, ["published-cv"], { tags: ["portfolio"], revalidate: 300 });

export async function getPublishedGeneratedCv(
  locale: AppLocale,
): Promise<PortfolioDto | null> {
  await connection();
  return getCachedGeneratedCv(locale, await publicationVersion());
}
