import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { getSiteIdentity } from "@/data/site";
import { PrintButton } from "@/components/cv/print-button";
import { ArtifactView } from "@/components/documents/artifact-view";
import { buttonVariants } from "@/components/ui/button";
import { getAdminDocumentArtifact } from "@/data/admin/documents";
import { DocumentKind, DocumentStatus } from "@/generated/prisma/client";
import { adminCopy } from "@/i18n/admin";
import { getDictionary } from "@/i18n/dictionaries";
import { hasLocale } from "@/i18n/config";
import { PublishForm } from "../document-workspace";

export default async function DocumentPreviewPage({
  params,
}: {
  params: Promise<{ lang: string; id: string }>;
}) {
  const { lang, id } = await params;
  if (!hasLocale(lang) || !z.uuid().safeParse(id).success) notFound();
  const artifact = await getAdminDocumentArtifact(id);
  if (!artifact) notFound();
  const artifactLocale = artifact.locale.toLowerCase() as "es" | "en";
  const [dictionary, identity] = await Promise.all([getDictionary(artifactLocale), getSiteIdentity(artifactLocale)]);
  const site = { url: identity.siteUrl, domain: identity.domain, languages: identity.cvLanguages };
  const copy = adminCopy[lang].documents;

  return (
    <div className="document-print-page">
      <div data-print-hidden>
        <Link href={`/admin/${lang}/documents`} className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeftIcon className="size-4" aria-hidden="true" />
          {copy.backToDocuments}
        </Link>
        <div className="mt-8 flex flex-wrap items-start justify-between gap-5 border-b border-border pb-6">
          <div>
            <p className="font-mono text-xs text-muted-foreground">{copy.kinds[artifact.kind]} · {artifact.locale}</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">{artifact.title}</h1>
          </div>
          <div className="flex flex-wrap gap-3">
            {artifact.applicationId && (
              <Link href={`/admin/${lang}/jobs/applications/${artifact.applicationId}`} className={buttonVariants({ variant: "outline" })}>
                {copy.openApplication}
              </Link>
            )}
            <PrintButton label={copy.printPdf} documentTitle={artifact.title} />
            {artifact.kind === DocumentKind.PUBLIC_CV && (
              <PublishForm id={artifact.id} copy={copy} enabled={artifact.status === DocumentStatus.DRAFT} />
            )}
          </div>
        </div>
      </div>
      <div className="mt-8 print:mt-0">
        <ArtifactView kind={artifact.kind} content={artifact.content} locale={artifactLocale} cvCopy={dictionary.cv} site={site} />
      </div>
    </div>
  );
}
