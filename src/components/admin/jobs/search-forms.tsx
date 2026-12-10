"use client";

import { LoaderCircleIcon, PlusIcon, SaveIcon } from "lucide-react";
import { useActionState, useState } from "react";

import { FormStatus, fieldClassName } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { createSourceAction, saveSearchProfileAction, type FormState, type SourceState } from "@/app/(admin)/admin/[lang]/(protected)/jobs/actions";
import type { JobSearchProfileData } from "@/data/jobs";
import { jobsCopy } from "@/i18n/admin/jobs";
import type { Locale } from "@/i18n/config";
import { jobWorkModes } from "@/lib/jobs/vocabulary";

const sourceKinds = ["greenhouse", "lever", "ashby", "feed"] as const;

export function SearchProfileForm({ locale, profile }: { locale: Locale; profile: JobSearchProfileData }) {
  const copy = jobsCopy[locale].jobs;
  const [state, action, pending] = useActionState<FormState, FormData>(saveSearchProfileAction, { status: "idle" });
  const s = copy.search;
  const d = copy.detail;
  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="expected" value={state.version ?? profile.updatedAt ?? ""} />
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2 disabled:opacity-60">
        <label className="text-sm font-medium">{s.roles}<textarea name="roles" rows={3} defaultValue={profile.roles.join("\n")} className={fieldClassName} /></label>
        <label className="text-sm font-medium">{s.keywords}<textarea name="keywords" rows={3} defaultValue={profile.keywords.join("\n")} className={fieldClassName} /></label>
        <label className="text-sm font-medium">{s.exclusions}<textarea name="exclusions" rows={3} defaultValue={profile.exclusions.join("\n")} className={fieldClassName} /></label>
        <label className="text-sm font-medium">{s.locations}<textarea name="locations" rows={3} defaultValue={profile.locations.join("\n")} className={fieldClassName} /></label>
        <label className="text-sm font-medium">
          {s.workMode}
          <select name="workMode" defaultValue={profile.workMode} className={fieldClassName}>
            {jobWorkModes.map((mode) => <option key={mode} value={mode}>{copy.workModes[mode]}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">{s.seniority}<input name="seniority" defaultValue={profile.seniority ?? ""} maxLength={80} className={fieldClassName} /></label>
        <label className="text-sm font-medium">{s.minSalary}<input name="minSalary" type="number" min={0} defaultValue={profile.minSalary ?? ""} className={fieldClassName} /></label>
        <label className="text-sm font-medium">{s.currency}<input name="currency" defaultValue={profile.currency ?? ""} maxLength={3} placeholder="MXN" className={fieldClassName} /></label>
        <label className="text-sm font-medium">
          {s.locale}
          <select name="locale" defaultValue={profile.locale} className={fieldClassName}><option value="es">Español</option><option value="en">English</option></select>
        </label>
        <label className="text-sm font-medium">{s.followUpDays}<input name="followUpDays" type="number" min={1} max={60} defaultValue={profile.followUpDays} className={fieldClassName} /></label>
      </fieldset>
      <fieldset disabled={pending} className="space-y-3 rounded-xl border border-border p-4 disabled:opacity-60">
        <legend className="px-1 text-sm font-semibold">{s.sharingTitle}</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" name="shareEmail" defaultChecked={profile.sharing.email} />{d.shareEmail}</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="sharePortfolio" defaultChecked={profile.sharing.portfolioUrl} />{d.sharePortfolio}</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="shareSocial" defaultChecked={profile.sharing.socialLinks} />{d.shareSocial}</label>
        </div>
        <label className="block w-48 text-sm font-medium">{d.linkExpiry}<input name="linkExpiryDays" type="number" min={1} max={180} defaultValue={profile.sharing.linkExpiryDays} className={fieldClassName} /></label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="autoApplyMailSuggestions" defaultChecked={profile.autoApplyMailSuggestions} className="mt-1" />{s.autoApply}</label>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>{pending ? <LoaderCircleIcon className="animate-spin" /> : <SaveIcon />}{pending ? s.saving : s.save}</Button>
        {state.status !== "idle" ? <FormStatus tone={state.status === "success" ? "success" : "error"} className="py-2">{copy.status[state.status]}</FormStatus> : null}
      </div>
    </form>
  );
}

export function SourceForm({ locale }: { locale: Locale }) {
  const copy = jobsCopy[locale].jobs;
  const [state, action, pending] = useActionState<SourceState, FormData>(createSourceAction, { status: "idle" });
  const [kind, setKind] = useState<(typeof sourceKinds)[number]>("greenhouse");
  const s = copy.search;
  const message = state.status === "success" ? s.sourceStatus.success(state.found ?? 0)
    : state.status === "duplicate" || state.status === "fetch-error" ? s.sourceStatus[state.status]
    : state.status !== "idle" ? copy.status[state.status] : null;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="lang" value={locale} />
      <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)_12rem] disabled:opacity-60">
        <label className="text-sm font-medium">
          {copy.detail.kind}
          <select name="kind" value={kind} onChange={(event) => setKind(event.target.value as typeof kind)} className={fieldClassName}>
            {sourceKinds.map((value) => <option key={value} value={value}>{s.sourceKinds[value]}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">
          {s.identifier}
          <input name="identifier" required placeholder={kind === "feed" ? "https://" : "boards.greenhouse.io/…"} className={fieldClassName} />
        </label>
        <label className="text-sm font-medium">{s.label}<input name="label" required maxLength={80} className={fieldClassName} /></label>
      </fieldset>
      <p className="text-xs text-muted-foreground">{s.identifierHint}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="outline" disabled={pending}>{pending ? <LoaderCircleIcon className="animate-spin" /> : <PlusIcon />}{pending ? s.adding : s.addSource}</Button>
        {message ? <FormStatus tone={state.status === "success" ? "success" : state.status === "fetch-error" ? "warning" : "error"} className="py-2">{message}</FormStatus> : null}
      </div>
    </form>
  );
}
