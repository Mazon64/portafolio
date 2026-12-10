import "server-only";

import { Locale, Prisma, SiteMediaKind } from "@/generated/prisma/client";
import { requireAdmin } from "@/lib/auth/authorization";
import { getPrisma } from "@/lib/prisma";
import { formatCvLanguages, siteMediaUrl, type CvLanguage } from "@/lib/site/identity";
import type { NormalizedSiteImage, SiteMediaKindName } from "@/lib/site/media";
import { automaticMetaTitle, readSiteIdentity } from "@/data/site";

export type AdminSiteMedia = { id: string; url: string; width: number; height: number; mimeType: string } | null;
export type AdminSiteTexts = { heroEyebrow: string; heroHeading: string; metaTitle: string; metaDescription: string; cvLanguages: string };
// metaTitle is the stored override (empty = automatic); automaticMetaTitle is what
// visitors see while it stays empty.
export type AdminSiteLocaleTexts = AdminSiteTexts & { automaticMetaTitle: string };
export type AdminSiteSettings = {
  available: boolean;
  updatedAt: string | null;
  brandName: string;
  initials: string;
  showPhotoInHero: boolean;
  logoInvertDark: boolean;
  photo: AdminSiteMedia;
  hero: AdminSiteMedia;
  logo: AdminSiteMedia;
  es: AdminSiteLocaleTexts;
  en: AdminSiteLocaleTexts;
};

export type SiteSettingsInput = {
  updatedAt: string | null;
  brandName: string;
  initials: string;
  showPhotoInHero: boolean;
  logoInvertDark: boolean;
  es: Omit<AdminSiteTexts, "cvLanguages"> & { cvLanguages: CvLanguage[] };
  en: Omit<AdminSiteTexts, "cvLanguages"> & { cvLanguages: CvLanguage[] };
};

export class SiteSettingsUnavailableError extends Error {
  constructor() {
    super("Site settings tables are not available");
    this.name = "SiteSettingsUnavailableError";
  }
}

// P2021: the table does not exist yet (migration pending in this database).
function missingTable(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2021" || error.code === "P2022");
}

const mediaSelect = { select: { id: true, width: true, height: true, mimeType: true } } as const;
const mediaOf = (media: { id: string; width: number; height: number; mimeType: string } | null): AdminSiteMedia =>
  media ? { ...media, url: siteMediaUrl(media.id) } : null;

export async function getAdminSiteSettings(): Promise<AdminSiteSettings> {
  await requireAdmin();
  // Defaults show what visitors currently see, so a first save keeps the site unchanged.
  const [identityEs, identityEn] = await Promise.all([readSiteIdentity("es"), readSiteIdentity("en")]);
  const defaults = (identity: typeof identityEs): AdminSiteLocaleTexts => ({
    heroEyebrow: identity.heroEyebrow,
    heroHeading: identity.heroHeading,
    metaTitle: "",
    automaticMetaTitle: automaticMetaTitle(identity),
    metaDescription: identity.metaDescription,
    cvLanguages: formatCvLanguages(identity.cvLanguages),
  });
  const base: AdminSiteSettings = {
    available: true,
    updatedAt: null,
    brandName: identityEs.brandName,
    initials: identityEs.initials,
    showPhotoInHero: true,
    logoInvertDark: false,
    photo: null,
    hero: null,
    logo: null,
    es: defaults(identityEs),
    en: defaults(identityEn),
  };
  try {
    const row = await getPrisma().siteSettings.findUnique({
      where: { key: "main" },
      select: {
        updatedAt: true, brandName: true, initials: true, showPhotoInHero: true, logoInvertDark: true, photo: mediaSelect, hero: mediaSelect, logo: mediaSelect,
        translations: { select: { locale: true, metaTitle: true } },
      },
    });
    if (!row) return base;
    const { translations, ...settings } = row;
    const storedTitle = (locale: Locale) => translations.find((item) => item.locale === locale)?.metaTitle ?? "";
    return {
      ...base,
      ...settings,
      updatedAt: row.updatedAt.getTime() === 0 ? null : row.updatedAt.toISOString(),
      photo: mediaOf(row.photo),
      hero: mediaOf(row.hero),
      logo: mediaOf(row.logo),
      es: { ...base.es, metaTitle: storedTitle(Locale.ES) },
      en: { ...base.en, metaTitle: storedTitle(Locale.EN) },
    };
  } catch (error) {
    if (missingTable(error)) return { ...base, available: false };
    throw error;
  }
}

const translationData = (texts: SiteSettingsInput["es"]) => ({
  heroEyebrow: texts.heroEyebrow,
  heroHeading: texts.heroHeading,
  metaTitle: texts.metaTitle,
  metaDescription: texts.metaDescription,
  cvLanguages: texts.cvLanguages as Prisma.InputJsonValue,
});

// Returns the new version, or null when another tab saved first.
export async function saveSiteSettings(input: SiteSettingsInput): Promise<string | null> {
  await requireAdmin();
  const updatedAt = new Date();
  const fields = { brandName: input.brandName, initials: input.initials, showPhotoInHero: input.showPhotoInHero, logoInvertDark: input.logoInvertDark, updatedAt };
  try {
    return await getPrisma().$transaction(async (tx) => {
      if (input.updatedAt) {
        const result = await tx.siteSettings.updateMany({ where: { key: "main", updatedAt: new Date(input.updatedAt) }, data: fields });
        if (result.count !== 1) return null;
      } else {
        const existing = await tx.siteSettings.findUnique({ where: { key: "main" }, select: { key: true, updatedAt: true } });
        // A row created by an image upload has no saved texts yet; adopt it.
        const hasTexts = existing ? await tx.siteSettingsTranslation.count({ where: { settingsKey: "main" } }) : 0;
        if (existing && hasTexts) return null;
        if (existing) await tx.siteSettings.update({ where: { key: "main" }, data: fields });
        else await tx.siteSettings.create({ data: { key: "main", ...fields } });
      }
      for (const [locale, texts] of [[Locale.ES, input.es], [Locale.EN, input.en]] as const) {
        await tx.siteSettingsTranslation.upsert({
          where: { settingsKey_locale: { settingsKey: "main", locale } },
          create: { settingsKey: "main", locale, ...translationData(texts) },
          update: translationData(texts),
        });
      }
      return updatedAt.toISOString();
    });
  } catch (error) {
    if (missingTable(error)) throw new SiteSettingsUnavailableError();
    throw error;
  }
}

const kindValue: Record<SiteMediaKindName, SiteMediaKind> = { photo: SiteMediaKind.PHOTO, hero: SiteMediaKind.HERO, logo: SiteMediaKind.LOGO };
const foreignKey = { photo: "photoMediaId", hero: "heroMediaId", logo: "logoMediaId" } as const;
const unreferenced = { photo: { photoFor: { none: {} } }, hero: { heroFor: { none: {} } }, logo: { logoFor: { none: {} } } } as const;

// Defaults are read before the transaction: a second connection inside it could
// wait forever on a single-connection pool.
async function settingsRowDefaults() {
  const existing = await getPrisma().siteSettings.findUnique({ where: { key: "main" }, select: { key: true } });
  if (existing) return null;
  const identity = await readSiteIdentity("es");
  return { brandName: identity.brandName, initials: identity.initials };
}

async function ensureSettingsRow(tx: Prisma.TransactionClient, defaults: { brandName: string; initials: string } | null) {
  if (!defaults) return;
  // The epoch marks "texts never saved", so the Appearance form adopts the row.
  await tx.siteSettings.upsert({ where: { key: "main" }, create: { key: "main", ...defaults, updatedAt: new Date(0) }, update: {} });
}

export async function replaceSiteMedia(kind: SiteMediaKindName, image: NormalizedSiteImage) {
  await requireAdmin();
  try {
    const defaults = await settingsRowDefaults();
    await getPrisma().$transaction(async (tx) => {
      await ensureSettingsRow(tx, defaults);
      const media = await tx.siteMedia.create({
        data: { kind: kindValue[kind], mimeType: image.mimeType, bytes: new Uint8Array(image.bytes), width: image.width, height: image.height, hash: image.hash },
        select: { id: true },
      });
      await tx.siteSettings.update({ where: { key: "main" }, data: { [foreignKey[kind]]: media.id } });
      await tx.siteMedia.deleteMany({ where: { kind: kindValue[kind], id: { not: media.id }, ...unreferenced[kind] } });
    });
  } catch (error) {
    if (missingTable(error)) throw new SiteSettingsUnavailableError();
    throw error;
  }
}

export async function clearSiteMedia(kind: SiteMediaKindName) {
  await requireAdmin();
  try {
    await getPrisma().$transaction(async (tx) => {
      await tx.siteSettings.updateMany({ where: { key: "main" }, data: { [foreignKey[kind]]: null } });
      await tx.siteMedia.deleteMany({ where: { kind: kindValue[kind], ...unreferenced[kind] } });
    });
  } catch (error) {
    if (missingTable(error)) throw new SiteSettingsUnavailableError();
    throw error;
  }
}
