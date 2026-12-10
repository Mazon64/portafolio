import { z } from "zod";

import type { Locale } from "@/i18n/config";
import { parseCvLanguages } from "@/lib/site/identity";

const validationCopy = {
  es: { required: "Este campo es obligatorio.", tooLong: "El contenido excede la longitud permitida.", languages: "Usa una línea por idioma con el formato «Idioma | Nivel» (máximo 12)." },
  en: { required: "This field is required.", tooLong: "The content exceeds the allowed length.", languages: "Use one line per language in the format “Language | Level” (up to 12)." },
} as const;

export const siteTextLimits = { brandName: 60, initials: 3, heroEyebrow: 80, heroHeading: 240, metaTitle: 90, metaDescription: 240, cvLanguages: 1_200 } as const;

export function createAppearanceSchema(locale: Locale) {
  const message = validationCopy[locale];
  const text = (maximum: number) => z.string().trim().min(1, message.required).max(maximum, message.tooLong);
  // Empty means automatic: "Name | Title" from the profile, so it follows later edits.
  const optionalText = (maximum: number) => z.string().trim().max(maximum, message.tooLong);
  const languages = z
    .string()
    .max(siteTextLimits.cvLanguages, message.tooLong)
    .transform((value) => parseCvLanguages(value))
    .refine((items) => items.length <= 12 && items.every((item) => item.name.length <= 60 && item.proficiency.length <= 120), message.languages);
  return z.object({
    updatedAt: z.union([z.iso.datetime(), z.literal("").transform(() => null)]),
    brandName: text(siteTextLimits.brandName),
    initials: text(siteTextLimits.initials),
    showPhotoInHero: z.boolean(),
    logoInvertDark: z.boolean(),
    esHeroEyebrow: text(siteTextLimits.heroEyebrow),
    esHeroHeading: text(siteTextLimits.heroHeading),
    esMetaTitle: optionalText(siteTextLimits.metaTitle),
    esMetaDescription: text(siteTextLimits.metaDescription),
    esCvLanguages: languages,
    enHeroEyebrow: text(siteTextLimits.heroEyebrow),
    enHeroHeading: text(siteTextLimits.heroHeading),
    enMetaTitle: optionalText(siteTextLimits.metaTitle),
    enMetaDescription: text(siteTextLimits.metaDescription),
    enCvLanguages: languages,
  });
}

export type AppearanceField = Exclude<keyof z.input<ReturnType<typeof createAppearanceSchema>>, "updatedAt">;
