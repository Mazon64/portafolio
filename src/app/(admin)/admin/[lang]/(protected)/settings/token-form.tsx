"use client";

import { CheckIcon, CopyIcon, KeyRoundIcon, LoaderCircleIcon } from "lucide-react";
import { useActionState, useState } from "react";

import { FormStatus, fieldClassName } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import type { AdminCopy } from "@/i18n/admin";
import { createTokenAction, type TokenState } from "./token-actions";

function Copy({ value, copy }: { value: string; copy: AdminCopy["settings"]["mcp"] }) {
  const [done, setDone] = useState(false);
  return (
    <Button type="button" size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }); }}>
      {done ? <CheckIcon /> : <CopyIcon />}{done ? copy.copied : copy.copy}
    </Button>
  );
}

export function TokenForm({ copy, endpoint }: { copy: AdminCopy["settings"]["mcp"]; endpoint: string }) {
  const [state, action, pending] = useActionState<TokenState, FormData>(createTokenAction, { status: "idle" });
  const command = state.token ? `claude mcp add --transport http portafolio ${endpoint} --header "Authorization: Bearer ${state.token}"` : "";
  return (
    <div className="space-y-4">
      <form action={action} className="flex flex-wrap items-end gap-3">
        <label className="min-w-48 flex-1 text-sm font-medium">{copy.name}<input name="name" required maxLength={80} placeholder={copy.namePlaceholder} className={fieldClassName} /></label>
        <label className="text-sm font-medium">
          {copy.expiry}
          <select name="expiry" defaultValue="90" className={fieldClassName}>
            {(["30", "90", "365", "never"] as const).map((value) => <option key={value} value={value}>{copy.expiries[value]}</option>)}
          </select>
        </label>
        <Button type="submit" disabled={pending}>{pending ? <LoaderCircleIcon className="animate-spin" /> : <KeyRoundIcon />}{pending ? copy.creating : copy.create}</Button>
      </form>
      {state.status === "created" && state.token ? (
        <div className="space-y-3 rounded-xl border border-border bg-muted/40 p-4 text-sm">
          <FormStatus tone="warning">{copy.created}</FormStatus>
          <div className="flex flex-wrap items-center gap-2"><code className="min-w-0 flex-1 font-mono break-all">{state.token}</code><Copy value={state.token} copy={copy} /></div>
          <p className="text-muted-foreground">{copy.command}</p>
          <div className="flex flex-wrap items-start gap-2"><code className="min-w-0 flex-1 rounded-lg bg-background p-3 font-mono text-xs break-all">{command}</code><Copy value={command} copy={copy} /></div>
        </div>
      ) : null}
      {state.status === "invalid" || state.status === "disabled" || state.status === "error" ? <FormStatus tone="error">{copy.status[state.status]}</FormStatus> : null}
    </div>
  );
}
