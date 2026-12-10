import { CvDocument, type CvSite } from "@/components/cv/cv-document";
import { DocumentKind } from "@/generated/prisma/client";
import type { getDictionary } from "@/i18n/dictionaries";
import {
  atsArtifactSchema,
  coverLetterArtifactSchema,
  customArtifactSchema,
  messageArtifactSchema,
  publicCvArtifactSchema,
} from "@/lib/documents/schemas";
import { AtsDocument, CoverLetterDocument, CustomDocument, MessageDocument } from "./artifact-document";

const reviewStageClass =
  "document-review-stage overflow-hidden rounded-2xl border border-border bg-muted/40 p-2 sm:p-6 lg:p-10";

// Renders any stored document on the review stage used by the admin preview and
// the private link page.
export function ArtifactView({
  kind,
  content,
  locale,
  cvCopy,
  site,
}: {
  kind: DocumentKind;
  content: unknown;
  locale: "es" | "en";
  cvCopy: Awaited<ReturnType<typeof getDictionary>>["cv"];
  site: CvSite;
}) {
  let document: React.ReactNode;
  switch (kind) {
    case DocumentKind.PUBLIC_CV: {
      const value = publicCvArtifactSchema.parse(content);
      document = (
        <div className="[&_.cv-document]:min-h-[min(11in,calc((100vw-2rem)*1.294))] [&_.cv-document]:max-w-[8.5in]">
          <CvDocument portfolio={value.portfolio} locale={locale} copy={cvCopy} site={site} />
        </div>
      );
      break;
    }
    case DocumentKind.ATS_CV:
      document = <AtsDocument value={atsArtifactSchema.parse(content)} locale={locale} />;
      break;
    case DocumentKind.COVER_LETTER:
      document = <CoverLetterDocument value={coverLetterArtifactSchema.parse(content)} />;
      break;
    case DocumentKind.MESSAGE:
      document = <MessageDocument value={messageArtifactSchema.parse(content)} />;
      break;
    case DocumentKind.CUSTOM:
      document = <CustomDocument value={customArtifactSchema.parse(content)} />;
      break;
  }
  return <div className={reviewStageClass}>{document}</div>;
}
