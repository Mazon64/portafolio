"use client";

import { LoaderCircleIcon, PlusIcon } from "lucide-react";
import { useActionState } from "react";

import { keepValues } from "@/components/admin/keep-form-values";
import { FormStatus, fieldClassName } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { createApplicationAction, type FormState } from "@/app/(admin)/admin/[lang]/(protected)/jobs/actions";
import { jobsCopy } from "@/i18n/admin/jobs";
import type { Locale } from "@/i18n/config";
import { applicationChannels } from "@/lib/jobs/schemas";

export function ManualApplicationForm({ locale }: { locale: Locale }) {
  const copy = jobsCopy[locale].jobs;
  const [state, action, pending] = useActionState<FormState, FormData>(createApplicationAction, { status: "idle" });
  const a = copy.applications;
  return (
    <form action={action} {...keepValues(state.status)}>
      <input type="hidden" name="lang" value={locale} />
      <fieldset disabled={pending} className="grid gap-4 disabled:opacity-60 sm:grid-cols-2">
        <label className="text-sm font-medium">{a.company}<input name="company" required maxLength={120} className={fieldClassName} /></label>
        <label className="text-sm font-medium">{a.role}<input name="role" required maxLength={200} className={fieldClassName} /></label>
        <label className="text-sm font-medium">{a.sourceUrl}<input name="sourceUrl" type="url" className={fieldClassName} /></label>
        <label className="text-sm font-medium">
          {a.channel}
          <select name="channel" defaultValue="portal" className={fieldClassName}>
            {applicationChannels.map((channel) => <option key={channel} value={channel}>{copy.channels[channel]}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">{a.contactName}<input name="contactName" maxLength={120} className={fieldClassName} /></label>
        <label className="text-sm font-medium">{a.contactEmail}<input name="contactEmail" type="email" className={fieldClassName} /></label>
        <label className="text-sm font-medium sm:col-span-2">{a.jobDescription}<textarea name="jobDescription" required minLength={40} rows={6} className={fieldClassName} /></label>
        {state.status !== "idle" ? <FormStatus tone="error" className="sm:col-span-2">{copy.status[state.status]}</FormStatus> : null}
        <div><Button type="submit">{pending ? <LoaderCircleIcon className="animate-spin" /> : <PlusIcon />}{a.create}</Button></div>
      </fieldset>
    </form>
  );
}
