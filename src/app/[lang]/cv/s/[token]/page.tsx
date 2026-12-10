import { createHmac } from "node:crypto";

import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

import { ArtifactView } from "@/components/documents/artifact-view";
import { PrintButton } from "@/components/cv/print-button";
import { openShareLink } from "@/data/jobs";
import { notifyCvViewed } from "@/lib/notifications/instant";
import { alertLater } from "@/lib/notifications/later";
import { getSiteIdentity } from "@/data/site";
import { hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { getAdminIdentity } from "@/lib/auth/authorization";

// Private, expiring document link shared with a company. Never indexed; unique
// visitors are counted without storing their address.
export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: "no-referrer",
};

const previewAgents = /bot|crawler|spider|preview|slack|facebookexternalhit|linkedin|whatsapp|telegram|discord|skype|googleimageproxy|outlook|headless/i;

async function visitor(token: string) {
  const request = await headers();
  const agent = request.get("user-agent") ?? "";
  // Link unfurlers, crawlers and the owner do not count as views.
  if (!agent || previewAgents.test(agent) || (await getAdminIdentity())) return null;
  const address = request.get("x-forwarded-for")?.split(",")[0]?.trim() || request.get("x-real-ip") || "unknown";
  const secret = process.env.AUTH_SECRET ?? "share-link";
  return createHmac("sha256", secret).update(`${token}:${address}:${agent}`).digest("hex");
}

export default async function SharedDocumentPage({ params }: { params: Promise<{ lang: string; token: string }> }) {
  const { lang, token } = await params;
  if (!hasLocale(lang)) notFound();
  const visitorHash = await visitor(token);
  const document = await openShareLink(token, visitorHash);
  if (!document) notFound();
  const viewEventId = document.viewEventId;
  if (viewEventId) alertLater(() => notifyCvViewed(viewEventId));
  const [dictionary, identity] = await Promise.all([getDictionary(document.locale), getSiteIdentity(document.locale)]);
  const site = { url: identity.siteUrl, domain: identity.domain, languages: identity.cvLanguages };
  return (
    <main id="main-content" tabIndex={-1} className="cv-page min-h-[calc(100svh-4rem)] bg-muted/35 px-4 py-10 outline-none sm:px-8 sm:py-14">
      <div data-print-hidden className="mx-auto mb-6 flex w-full max-w-[210mm] items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{document.title}</p>
        <PrintButton label={dictionary.cv.print} documentTitle={document.title} />
      </div>
      <ArtifactView kind={document.kind} content={document.content} locale={document.locale} cvCopy={dictionary.cv} site={site} />
    </main>
  );
}
