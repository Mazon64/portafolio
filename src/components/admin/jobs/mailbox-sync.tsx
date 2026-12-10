"use client";

import { LoaderCircleIcon, RefreshCwIcon } from "lucide-react";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { syncMailboxAction, type SyncState } from "@/app/(admin)/admin/[lang]/(protected)/jobs/inbox/actions";
import { jobsCopy } from "@/i18n/admin/jobs";
import type { Locale } from "@/i18n/config";

export function MailboxSyncButton({ locale }: { locale: Locale }) {
  const copy = jobsCopy[locale].jobs;
  const [state, action, pending] = useActionState<SyncState, FormData>(syncMailboxAction, { status: "idle" });
  const i = copy.inbox;
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="lang" value={locale} />
      <Button type="submit" variant="outline" disabled={pending}>{pending ? <LoaderCircleIcon className="animate-spin" /> : <RefreshCwIcon />}{pending ? i.syncing : i.sync}</Button>
      {state.status === "synced" ? <p role="status" className="text-sm text-muted-foreground">{i.syncResult(state.fetched ?? 0)}</p> : null}
      {state.status === "reauth" ? <p role="alert" className="text-sm text-destructive">{i.needsReconnect}</p> : null}
      {state.status === "error" || state.status === "disabled" ? <p role="alert" className="text-sm text-destructive">{copy.status[state.status === "error" ? "error" : "disabled"]}</p> : null}
    </form>
  );
}
