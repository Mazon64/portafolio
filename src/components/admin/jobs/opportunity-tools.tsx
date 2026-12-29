"use client";

import { LoaderCircleIcon, RefreshCwIcon, SparklesIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";

import { keepValues } from "@/components/admin/keep-form-values";
import { FormStatus, fieldClassName } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { importOpportunityAction, runDiscoveryAction, type DiscoveryState, type ImportState } from "@/app/(admin)/admin/[lang]/(protected)/jobs/actions";
import { jobsCopy } from "@/i18n/admin/jobs";
import type { Locale } from "@/i18n/config";

export function ImportOpportunityForm({ locale }: { locale: Locale }) {
  const copy = jobsCopy[locale].jobs;
  const [state, action, pending] = useActionState<ImportState, FormData>(importOpportunityAction, { status: "idle" });
  const router = useRouter();
  useEffect(() => {
    if (state.status === "success" && state.opportunityId) router.push(`/admin/${locale}/jobs/opportunities/${state.opportunityId}`);
  }, [locale, router, state]);
  const importCopy = copy.opportunities.importStatus;
  const message = state.status === "success" ? (state.created ? importCopy.success : importCopy.existing)
    : state.status in importCopy ? importCopy[state.status as keyof typeof importCopy]
    : copy.status[state.status as keyof typeof copy.status];
  return (
    <form action={action} {...keepValues(state.status)} className="space-y-4">
      <input type="hidden" name="lang" value={locale} />
      <fieldset disabled={pending} className="space-y-4 disabled:opacity-60">
        <label className="block text-sm font-medium">
          {copy.opportunities.url}
          <input name="url" type="url" inputMode="url" placeholder="https://" className={fieldClassName} />
        </label>
        <details className="group">
          <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">{copy.opportunities.text}</summary>
          <label className="mt-3 block text-sm font-medium">
            <span className="sr-only">{copy.opportunities.text}</span>
            <textarea name="text" rows={6} className={fieldClassName} />
            <span className="mt-1 block text-xs font-normal text-muted-foreground">{copy.opportunities.textHint}</span>
          </label>
        </details>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit">
            {pending ? <LoaderCircleIcon className="animate-spin" /> : <SparklesIcon />}
            {pending ? copy.opportunities.importing : copy.opportunities.import}
          </Button>
        </div>
      </fieldset>
      {state.status !== "idle" ? <FormStatus tone={state.status === "success" ? "success" : "error"}>{message}</FormStatus> : null}
    </form>
  );
}

export function RunDiscoveryForm({ locale }: { locale: Locale }) {
  const copy = jobsCopy[locale].jobs;
  const [state, action, pending] = useActionState<DiscoveryState, FormData>(runDiscoveryAction, { status: "idle" });
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="lang" value={locale} />
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? <LoaderCircleIcon className="animate-spin" /> : <RefreshCwIcon />}
        {pending ? copy.opportunities.running : copy.opportunities.run}
      </Button>
      {state.status === "success" ? (
        <p role="status" className="text-sm text-muted-foreground">{copy.opportunities.runResult(state.inserted ?? 0, state.scored ?? 0, state.errors ?? 0)}</p>
      ) : state.status !== "idle" ? (
        <p role="alert" className="text-sm text-destructive">{copy.status[state.status]}</p>
      ) : null}
    </form>
  );
}
