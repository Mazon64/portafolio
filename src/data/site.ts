import "server-only";

import { unstable_cache } from "next/cache";
import { z } from "zod";

import { getSiteUrl } from "@/config/env";
import { Locale } from "@/generated/prisma/client";
import { getDictionary } from "@/i18n/dictionaries";
import type { Locale as AppLocale } from "@/i18n/config";
import { getPrisma } from "@/lib/prisma";
import { initialsOf, shortName, siteMediaUrl, type CvLanguage, type SiteIdentity } from "@/lib/site/identity";

export type { SiteIdentity } from "@/lib/site/identity";

const databaseLocale: Record<AppLocale, Locale> = { es: Locale.ES, en: Locale.EN };
const cvLanguagesSchema = z.array(z.object({ name: z.string().trim().min(1).max(60), proficiency: z.string().trim().max(120) })).max(12);
const mediaSelect = { select: { id: true, width: true, height: true, mimeType: true } } as const;

async function querySiteRecords(locale: AppLocale) {
  const prisma = getPrisma();
  const selectedLocale = databaseLocale[locale];
  const [profile, settings] = await Promise.all([
    prisma.profile.findUnique({
      where: { slug: "main-profile" },
      select: { fullName: true, email: true, translations: { where: { locale: selectedLocale }, select: { title: true } } },
    }),
    // A database that has not received the site settings migration keeps working
    // with derived defaults.
    prisma.siteSettings
      .findUnique({
        where: { key: "main" },
        select: {
          brandName: true, initials: true, showPhotoInHero: true, logoInvertDark: true,
          photo: mediaSelect, hero: mediaSelect, logo: mediaSelect,
          translations: { where: { locale: selectedLocale }, select: { heroEyebrow: true, heroHeading: true, metaTitle: true, metaDescription: true, cvLanguages: true } },
        },
      })
      .catch(() => null),
  ]);
  return { profile, settings };
}

type SiteRecords = Awaited<ReturnType<typeof querySiteRecords>>;

const getCachedSiteRecords = unstable_cache(querySiteRecords, ["site-identity"], { tags: ["portfolio"], revalidate: 300 });

// "Name | Title": the site title while the owner has not set one.
export function automaticMetaTitle(identity: { fullName: string; title: string }) {
  return [identity.fullName, identity.title].filter(Boolean).join(" | ");
}

export async function buildSiteIdentity(locale: AppLocale, records: SiteRecords | null): Promise<SiteIdentity> {
  const dictionary = await getDictionary(locale);
  const siteUrl = getSiteUrl();
  const fullName = records?.profile?.fullName?.trim() ?? "";
  const title = records?.profile?.translations[0]?.title?.trim() ?? "";
  const settings = records?.settings ?? null;
  const translation = settings?.translations[0];
  const brandName = settings?.brandName?.trim() || shortName(fullName) || dictionary.metadata.title;
  const languages = cvLanguagesSchema.safeParse(translation?.cvLanguages);
  const image = (media: { id: string; width: number; height: number } | null | undefined) =>
    media ? { url: siteMediaUrl(media.id), width: media.width, height: media.height } : null;
  return {
    brandName,
    initials: settings?.initials?.trim() || initialsOf(brandName),
    fullName: fullName || brandName,
    title,
    email: records?.profile?.email ?? null,
    logo: settings?.logo ? { ...image(settings.logo)!, mimeType: settings.logo.mimeType, invertDark: settings.logoInvertDark } : null,
    photo: image(settings?.photo),
    hero: image(settings?.hero),
    showPhotoInHero: settings?.showPhotoInHero ?? true,
    heroEyebrow: translation?.heroEyebrow || dictionary.home.eyebrow,
    heroHeading: translation?.heroHeading || dictionary.home.heading,
    metaTitle: translation?.metaTitle || (fullName ? automaticMetaTitle({ fullName, title }) : dictionary.metadata.title),
    metaDescription: translation?.metaDescription || dictionary.metadata.description,
    cvLanguages: languages.success ? (languages.data as CvLanguage[]) : [],
    siteUrl: siteUrl ? siteUrl.origin : null,
    domain: siteUrl ? siteUrl.hostname : null,
  };
}

// Public identity: brand, images, hero copy and metadata. Cached under the
// "portfolio" tag so static layouts revalidate when the admin saves. Falls back to
// neutral defaults when the database is unavailable (for example during a build).
export async function getSiteIdentity(locale: AppLocale): Promise<SiteIdentity> {
  const records = await getCachedSiteRecords(locale).catch(() => null);
  return buildSiteIdentity(locale, records);
}

// Uncached read for server-side work outside a request render (emails, chat, jobs).
export async function readSiteIdentity(locale: AppLocale): Promise<SiteIdentity> {
  const records = await querySiteRecords(locale).catch(() => null);
  return buildSiteIdentity(locale, records);
}
