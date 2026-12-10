"use server";

import { updateTag } from "next/cache";

import { isCmsWriteEnabled } from "@/config/env";
import { clearSiteMedia, replaceSiteMedia, saveSiteSettings, SiteSettingsUnavailableError } from "@/data/admin/site";
import { hasLocale } from "@/i18n/config";
import { requireAdmin } from "@/lib/auth/authorization";
import { normalizeSiteImage, SiteMediaError, type SiteMediaKindName } from "@/lib/site/media";
import type { AppearanceFormState, MediaActionState } from "./site-form-state";
import { createAppearanceSchema } from "./site-schema";

const mediaKinds = new Set<SiteMediaKindName>(["photo", "hero", "logo"]);

function refreshPublicSite(): "success" | "cache-error" {
  try {
    updateTag("portfolio");
    return "success";
  } catch (error) {
    console.error("Site settings saved, but public cache invalidation failed", error);
    return "cache-error";
  }
}

export async function saveAppearanceAction(state: AppearanceFormState, formData: FormData): Promise<AppearanceFormState> {
  try {
    await requireAdmin();
  } catch {
    return { status: "error", updatedAt: state.updatedAt };
  }
  if (!isCmsWriteEnabled()) return { status: "disabled", updatedAt: state.updatedAt };

  const requestedLocale = String(formData.get("uiLocale") ?? "");
  const locale = hasLocale(requestedLocale) ? requestedLocale : "en";
  const text = (name: string) => String(formData.get(name) ?? "");
  const result = createAppearanceSchema(locale).safeParse({
    updatedAt: text("updatedAt"),
    brandName: text("brandName"),
    initials: text("initials"),
    showPhotoInHero: formData.get("showPhotoInHero") === "on",
    logoInvertDark: formData.get("logoInvertDark") === "on",
    ...Object.fromEntries(
      ["es", "en"].flatMap((prefix) =>
        ["HeroEyebrow", "HeroHeading", "MetaTitle", "MetaDescription", "CvLanguages"].map((field) => [`${prefix}${field}`, text(`${prefix}${field}`)]),
      ),
    ),
  });
  if (!result.success) return { status: "invalid", errors: result.error.flatten().fieldErrors, updatedAt: state.updatedAt };

  const value = result.data;
  try {
    const updatedAt = await saveSiteSettings({
      updatedAt: value.updatedAt,
      brandName: value.brandName,
      initials: value.initials.toLocaleUpperCase(),
      showPhotoInHero: value.showPhotoInHero,
      logoInvertDark: value.logoInvertDark,
      es: { heroEyebrow: value.esHeroEyebrow, heroHeading: value.esHeroHeading, metaTitle: value.esMetaTitle, metaDescription: value.esMetaDescription, cvLanguages: value.esCvLanguages },
      en: { heroEyebrow: value.enHeroEyebrow, heroHeading: value.enHeroHeading, metaTitle: value.enMetaTitle, metaDescription: value.enMetaDescription, cvLanguages: value.enCvLanguages },
    });
    if (!updatedAt) return { status: "conflict", updatedAt: state.updatedAt };
    return { status: refreshPublicSite(), updatedAt };
  } catch (error) {
    if (error instanceof SiteSettingsUnavailableError) return { status: "unavailable", updatedAt: state.updatedAt };
    console.error("Failed to save site settings", error);
    return { status: "error", updatedAt: state.updatedAt };
  }
}

export async function uploadSiteMediaAction(_state: MediaActionState, formData: FormData): Promise<MediaActionState> {
  try {
    await requireAdmin();
  } catch {
    return { status: "error" };
  }
  if (!isCmsWriteEnabled()) return { status: "disabled" };
  const kind = String(formData.get("kind") ?? "") as SiteMediaKindName;
  const file = formData.get("file");
  if (!mediaKinds.has(kind) || !(file instanceof Blob)) return { status: "invalid" };
  try {
    await replaceSiteMedia(kind, await normalizeSiteImage(kind, file));
    return { status: refreshPublicSite() };
  } catch (error) {
    if (error instanceof SiteMediaError) return { status: "invalid" };
    if (error instanceof SiteSettingsUnavailableError) return { status: "unavailable" };
    console.error("Failed to store a site image", error);
    return { status: "error" };
  }
}

export async function removeSiteMediaAction(_state: MediaActionState, formData: FormData): Promise<MediaActionState> {
  try {
    await requireAdmin();
  } catch {
    return { status: "error" };
  }
  if (!isCmsWriteEnabled()) return { status: "disabled" };
  const kind = String(formData.get("kind") ?? "") as SiteMediaKindName;
  if (!mediaKinds.has(kind)) return { status: "invalid" };
  try {
    await clearSiteMedia(kind);
    const status = refreshPublicSite();
    return { status: status === "success" ? "removed" : status };
  } catch (error) {
    if (error instanceof SiteSettingsUnavailableError) return { status: "unavailable" };
    console.error("Failed to remove a site image", error);
    return { status: "error" };
  }
}
