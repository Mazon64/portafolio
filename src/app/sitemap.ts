import type { MetadataRoute } from "next";

import { getSiteUrl } from "@/config/env";
import { locales } from "@/i18n/config";

const pages = ["", "/cv"];

// Public pages, each one linked to its version in the other language.
export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = getSiteUrl();
  if (!siteUrl) return [];

  return pages.flatMap((page) => {
    const languages = Object.fromEntries(locales.map((locale) => [locale, new URL(`/${locale}${page}`, siteUrl).href]));
    return locales.map((locale) => ({ url: languages[locale], alternates: { languages } }));
  });
}
