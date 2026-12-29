"use client";

import { CheckIcon, CopyIcon, KeyRoundIcon, LoaderCircleIcon } from "lucide-react";
import { useActionState, useState } from "react";

import { keepValues } from "@/components/admin/keep-form-values";
import { FormStatus, fieldClassName } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import type { AdminCopy } from "@/i18n/admin";
import { createTokenAction, type TokenState } from "./token-actions";

type McpCopy = AdminCopy["settings"]["mcp"];

function Copy({ value, copy }: { value: string; copy: McpCopy }) {
  const [done, setDone] = useState(false);
  return (
    <Button type="button" size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }); }}>
      {done ? <CheckIcon /> : <CopyIcon />}{done ? copy.copied : copy.copy}
    </Button>
  );
}

function Snippet({ value, copy, label }: { value: string; copy: McpCopy; label?: string }) {
  return (
    <div className="space-y-1.5">
      {label ? <span className="block text-xs font-medium text-muted-foreground">{label}</span> : null}
      <code className="block rounded-lg bg-background p-3 font-mono text-xs leading-5 break-all whitespace-pre-wrap">{value}</code>
      <div className="flex justify-end"><Copy value={value} copy={copy} /></div>
    </div>
  );
}

// The same token works with every client: each one only needs the address and the token
// sent as "Authorization: Bearer".
function Connections({ token, endpoint, copy }: { token: string; endpoint: string; copy: McpCopy }) {
  const clients = copy.clients;
  const claudeCode = `claude mcp add --transport http portafolio ${endpoint} --header "Authorization: Bearer ${token}"`;
  const codex = `[mcp_servers.portafolio]\nurl = "${endpoint}"\nhttp_headers = { "Authorization" = "Bearer ${token}" }`;
  const site = endpoint.replace(/\/api\/mcp$/, "");
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <section className="space-y-3 rounded-xl border border-border bg-background/60 p-4">
        <h4 className="text-sm font-semibold">{clients.claude.title}</h4>
        <p className="text-xs leading-5 text-muted-foreground">{clients.claude.steps}</p>
        <Snippet value={endpoint} copy={copy} label={copy.address} />
        <Snippet value={token} copy={copy} label={copy.token} />
      </section>
      <section className="space-y-3 rounded-xl border border-border bg-background/60 p-4">
        <h4 className="text-sm font-semibold">{clients.claudeCode.title}</h4>
        <p className="text-xs leading-5 text-muted-foreground">{clients.claudeCode.steps}</p>
        <Snippet value={claudeCode} copy={copy} />
      </section>
      <section className="space-y-3 rounded-xl border border-border bg-background/60 p-4">
        <h4 className="text-sm font-semibold">{clients.codex.title}</h4>
        <p className="text-xs leading-5 text-muted-foreground">{clients.codex.steps}</p>
        <Snippet value={codex} copy={copy} />
      </section>
      <section className="space-y-3 rounded-xl border border-border bg-background/60 p-4">
        <h4 className="text-sm font-semibold">{clients.runner.title}</h4>
        <p className="text-xs leading-5 text-muted-foreground">{clients.runner.steps}</p>
        <Snippet value={`node scripts/agent-runner.mjs setup --site ${site} --token ${token}`} copy={copy} label={clients.runner.save} />
        <Snippet value="node scripts/agent-runner.mjs" copy={copy} label={clients.runner.start} />
      </section>
    </div>
  );
}

export function TokenForm({ copy, endpoint }: { copy: McpCopy; endpoint: string }) {
  const [state, action, pending] = useActionState<TokenState, FormData>(createTokenAction, { status: "idle" });
  return (
    <div className="space-y-4">
      <form action={action} {...keepValues(state.status)} className="flex flex-wrap items-end gap-3">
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
        <div className="space-y-4 rounded-xl border border-border bg-muted/40 p-4 text-sm">
          <FormStatus tone="warning">{copy.created}</FormStatus>
          <Connections token={state.token} endpoint={endpoint} copy={copy} />
        </div>
      ) : null}
      {state.status === "invalid" || state.status === "disabled" || state.status === "error" ? <FormStatus tone="error">{copy.status[state.status]}</FormStatus> : null}
    </div>
  );
}
