import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import { getCvContent } from "@/data/portfolio";
import { getPublishedGeneratedCv } from "@/data/generated-documents";
import { getSiteIdentity } from "@/data/site";

import { CvDocument } from "./cv-document";

export async function CvContent({
  locale,
  copy,
}: {
  locale: Locale;
  copy: Dictionary["cv"];
}) {
  const [portfolio, identity] = await Promise.all([
    getPublishedGeneratedCv(locale).then((cv) => cv ?? getCvContent(locale)),
    getSiteIdentity(locale),
  ]);

  return <CvDocument portfolio={portfolio} locale={locale} copy={copy} site={{ url: identity.siteUrl, domain: identity.domain, languages: identity.cvLanguages }} />;
}
