import "server-only";

import { getSiteUrl } from "@/config/env";
import { getSiteIdentity } from "@/data/site";
import type { EmailSite } from "@/emails/email-frame";
import type { Locale } from "@/i18n/config";

// The site's identity for an email header, with absolute URLs.
export async function emailSite(locale: Locale): Promise<EmailSite> {
  const identity = await getSiteIdentity(locale);
  return {
    brandName: identity.brandName,
    initials: identity.initials,
    url: identity.siteUrl,
    domain: identity.domain,
    // Email clients handle PNG far better than WebP or SVG.
    logoPngUrl: identity.logo && identity.siteUrl ? new URL(`${identity.logo.url}?format=png`, identity.siteUrl).href : null,
  };
}

// Absolute link to a page of the admin panel, for buttons in alerts.
export function adminUrl(locale: Locale, path: string) {
  return new URL(`/admin/${locale}${path}`, getSiteUrl() ?? "http://localhost:3000").href;
}
