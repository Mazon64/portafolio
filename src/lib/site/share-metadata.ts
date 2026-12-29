import type { Metadata } from "next";

import { getSiteUrl } from "@/config/env";
import type { Locale } from "@/i18n/config";
import type { SiteIdentity } from "@/lib/site/identity";

// What social networks and messaging apps show for a public page. Each page declares
// its own: Next replaces the whole openGraph object instead of merging the inherited one.
// The image comes from the opengraph-image file of the segment.
export function shareMetadata(
  locale: Locale,
  identity: Pick<SiteIdentity, "brandName">,
  page: { path: string; title: string; description: string },
): Pick<Metadata, "openGraph" | "twitter"> {
  return {
    openGraph: {
      type: "website",
      siteName: identity.brandName,
      title: page.title,
      description: page.description,
      locale: locale === "es" ? "es_MX" : "en_US",
      ...(getSiteUrl() ? { url: page.path } : {}),
    },
    twitter: { card: "summary_large_image", title: page.title, description: page.description },
  };
}
