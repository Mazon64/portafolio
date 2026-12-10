"use client";

import { SaveIcon } from "lucide-react";
import Image from "next/image";
import { useActionState, useState } from "react";

import { fieldClassName, FormStatus, SectionCard, statusTone } from "@/components/admin/ui";
import { BrandMark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import type { AdminSiteSettings } from "@/data/admin/site";
import type { AdminCopy } from "@/i18n/admin";
import type { Locale } from "@/i18n/config";
import { saveAppearanceAction } from "./actions";
import { initialAppearanceState, type AppearanceFormState } from "./site-form-state";
import { siteTextLimits, type AppearanceField } from "./site-schema";

type AppearanceCopy = AdminCopy["appearance"];
type Values = Record<AppearanceField, string | boolean>;

function initialValues(settings: AdminSiteSettings): Values {
  return {
    brandName: settings.brandName,
    initials: settings.initials,
    showPhotoInHero: settings.showPhotoInHero,
    logoInvertDark: settings.logoInvertDark,
    esHeroEyebrow: settings.es.heroEyebrow,
    esHeroHeading: settings.es.heroHeading,
    esMetaTitle: settings.es.metaTitle,
    esMetaDescription: settings.es.metaDescription,
    esCvLanguages: settings.es.cvLanguages,
    enHeroEyebrow: settings.en.heroEyebrow,
    enHeroHeading: settings.en.heroHeading,
    enMetaTitle: settings.en.metaTitle,
    enMetaDescription: settings.en.metaDescription,
    enCvLanguages: settings.en.cvLanguages,
  };
}

export function AppearanceForm({
  settings,
  profile,
  domain,
  locale,
  copy,
  enabled,
}: {
  settings: AdminSiteSettings;
  profile: { fullName: string; title: Record<Locale, string> };
  domain: string | null;
  locale: Locale;
  copy: AppearanceCopy;
  enabled: boolean;
}) {
  const [state, action, pending] = useActionState(saveAppearanceAction, { ...initialAppearanceState, updatedAt: settings.updatedAt });
  const [values, setValues] = useState(() => initialValues(settings));
  const previewLocale = locale;
  const text = (field: AppearanceField) => String(values[field]);
  const message = state.status === "idle" ? null : copy.status[state.status];

  function onChange(event: React.FormEvent<HTMLFormElement>) {
    const target = event.target as HTMLInputElement | HTMLTextAreaElement;
    if (!target.name || !(target.name in values)) return;
    setValues((current) => ({ ...current, [target.name]: target.type === "checkbox" ? (target as HTMLInputElement).checked : target.value }));
  }

  const field = (name: AppearanceField, label: string, options: { multiline?: number; hint?: string; placeholder?: string; maxLength: number; required?: boolean }) => (
    <TextField name={name} label={label} state={state} defaultValue={text(name)} disabled={!enabled} {...options} />
  );

  return (
    <form action={action} onChange={onChange} className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <input type="hidden" name="uiLocale" value={locale} />
      <input type="hidden" name="updatedAt" value={state.updatedAt ?? ""} />

      <div className="min-w-0 space-y-8">
        <SectionCard id="identity" title={copy.identityTitle} description={copy.identityDescription}>
          <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_8rem]">
            {field("brandName", copy.brandName, { hint: copy.brandNameHint, maxLength: siteTextLimits.brandName })}
            {field("initials", copy.initials, { maxLength: siteTextLimits.initials })}
          </div>
          <Checkbox name="logoInvertDark" label={copy.logoInvertDark} defaultChecked={settings.logoInvertDark} disabled={!enabled} />
        </SectionCard>

        <SectionCard id="cover" title={copy.heroTitle} description={copy.heroDescription}>
          <Checkbox name="showPhotoInHero" label={copy.showPhotoInHero} defaultChecked={settings.showPhotoInHero} disabled={!enabled} />
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            {(["es", "en"] as const).map((prefix) => (
              <fieldset key={prefix} className="space-y-5 rounded-xl border border-border p-5">
                <legend className="px-2 font-mono text-xs tracking-[0.16em] uppercase">{prefix === "es" ? copy.spanish : copy.english}</legend>
                {field(`${prefix}HeroEyebrow`, copy.heroEyebrow, { maxLength: siteTextLimits.heroEyebrow })}
                {field(`${prefix}HeroHeading`, copy.heroHeading, { multiline: 3, maxLength: siteTextLimits.heroHeading })}
              </fieldset>
            ))}
          </div>
        </SectionCard>

        <SectionCard id="metadata" title={copy.metadataTitle} description={copy.metadataDescription}>
          <div className="grid gap-6 lg:grid-cols-2">
            {(["es", "en"] as const).map((prefix) => (
              <fieldset key={prefix} className="space-y-5 rounded-xl border border-border p-5">
                <legend className="px-2 font-mono text-xs tracking-[0.16em] uppercase">{prefix === "es" ? copy.spanish : copy.english}</legend>
                {field(`${prefix}MetaTitle`, copy.metaTitle, { maxLength: siteTextLimits.metaTitle, required: false, placeholder: settings[prefix].automaticMetaTitle, hint: copy.metaTitleHint })}
                {field(`${prefix}MetaDescription`, copy.metaDescription, { multiline: 3, maxLength: siteTextLimits.metaDescription })}
              </fieldset>
            ))}
          </div>
        </SectionCard>

        <SectionCard id="cv" title={copy.cvTitle} description={copy.cvDescription}>
          <div className="grid gap-6 lg:grid-cols-2">
            {(["es", "en"] as const).map((prefix) => (
              <TextField
                key={prefix}
                name={`${prefix}CvLanguages`}
                label={`${copy.cvLanguages} · ${prefix === "es" ? copy.spanish : copy.english}`}
                state={state}
                defaultValue={text(`${prefix}CvLanguages`)}
                multiline={4}
                required={false}
                placeholder={copy.cvLanguagesPlaceholder}
                maxLength={siteTextLimits.cvLanguages}
                disabled={!enabled}
              />
            ))}
          </div>
        </SectionCard>

        <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-4 rounded-2xl border border-border bg-background/90 p-4 shadow-lg backdrop-blur">
          <Button type="submit" size="lg" disabled={!enabled || pending}>
            <SaveIcon />
            {pending ? copy.saving : copy.save}
          </Button>
          {message ? <FormStatus tone={statusTone(state.status)} className="flex-1">{message}</FormStatus> : null}
        </div>
      </div>

      <aside className="xl:sticky xl:top-8 xl:self-start" aria-label={copy.preview}>
        <p className="font-mono text-xs tracking-[0.16em] text-muted-foreground uppercase">{copy.preview}</p>
        <div className="relative mt-3 isolate overflow-hidden rounded-2xl border border-border bg-background p-5">
          {settings.hero ? (
            <div className="absolute inset-0 -z-10" aria-hidden="true">
              <Image src={settings.hero.url} alt="" fill unoptimized sizes="22rem" className="object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-background via-background/85 to-background/45" />
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            <BrandMark brand={{ brandName: text("brandName"), initials: text("initials"), logo: settings.logo ? { ...settings.logo, invertDark: Boolean(values.logoInvertDark) } : null }} className="size-6" />
            <span className="text-xs font-medium">{text("brandName")}<span className="text-muted-foreground">.</span></span>
          </div>
          <div className="mt-10 flex items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="font-mono text-[0.6rem] tracking-[0.18em] text-muted-foreground uppercase">{text(`${previewLocale}HeroEyebrow`)}</p>
              <p className="mt-2 text-2xl leading-none font-semibold tracking-[-0.05em]">{profile.fullName}</p>
              <p className="mt-2 text-sm font-medium">{profile.title[previewLocale]}</p>
              <p className="mt-4 border-t border-border pt-3 text-xs leading-5">{text(`${previewLocale}HeroHeading`)}</p>
            </div>
            {values.showPhotoInHero && settings.photo ? (
              <Image src={settings.photo.url} alt="" width={settings.photo.width} height={settings.photo.height} unoptimized className="aspect-[4/5] w-16 shrink-0 rounded-lg border border-border object-cover" />
            ) : null}
          </div>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{copy.previewNote}</p>

        <div className="mt-6 rounded-2xl border border-border bg-card p-4">
          <p className="truncate text-xs text-muted-foreground">{domain ?? "example.com"}</p>
          <p className="mt-1 line-clamp-2 text-base leading-6 font-medium text-blue-700 dark:text-blue-400">{text(`${previewLocale}MetaTitle`) || settings[previewLocale].automaticMetaTitle}</p>
          <p className="mt-1 line-clamp-3 text-sm leading-5 text-muted-foreground">{text(`${previewLocale}MetaDescription`)}</p>
        </div>
      </aside>
    </form>
  );
}

function TextField({
  name,
  label,
  state,
  defaultValue,
  multiline,
  hint,
  placeholder,
  maxLength,
  required = true,
  disabled,
}: {
  name: AppearanceField;
  label: string;
  state: AppearanceFormState;
  defaultValue: string;
  multiline?: number;
  hint?: string;
  placeholder?: string;
  maxLength: number;
  required?: boolean;
  disabled: boolean;
}) {
  const error = state.errors?.[name]?.[0];
  const describedBy = [hint ? `${name}-hint` : null, error ? `${name}-error` : null].filter(Boolean).join(" ") || undefined;
  const shared = { id: name, name, defaultValue, maxLength, required, disabled, placeholder, "aria-invalid": Boolean(error), "aria-describedby": describedBy, className: fieldClassName };
  return (
    <label className="block text-sm font-medium" htmlFor={name}>
      {label}
      {multiline ? <textarea rows={multiline} {...shared} /> : <input {...shared} />}
      {hint ? <span id={`${name}-hint`} className="mt-1.5 block text-xs font-normal text-muted-foreground">{hint}</span> : null}
      {error ? <span id={`${name}-error`} className="mt-1.5 block text-sm font-normal text-destructive">{error}</span> : null}
    </label>
  );
}

function Checkbox({ name, label, defaultChecked, disabled }: { name: AppearanceField; label: string; defaultChecked: boolean; disabled: boolean }) {
  return (
    <label className="mt-5 flex items-center gap-3 text-sm font-medium">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} disabled={disabled} className="size-4 rounded border-input accent-foreground" />
      {label}
    </label>
  );
}
