"use client";

import { CheckCircle2Icon, CircleDashedIcon, CircleSlashIcon, SaveIcon } from "lucide-react";
import { useActionState } from "react";

import { Badge, fieldClassName, FormStatus, statusTone } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import type { PlatformCopy } from "@/i18n/admin/platform";
import type { PlatformFlag, PlatformGroup, PlatformKey } from "@/lib/platform/registry";
import { cn } from "@/lib/utils";
import { savePlatformSettingsAction } from "./platform-actions";
import type { PlatformFormState } from "./platform-form-state";

export type Requirement = { name: string; label: string; href: string | null };
export type ModuleView = {
  key: PlatformFlag;
  checked: boolean;
  source: "panel" | "env" | "none";
  state: "ready" | "partial" | "off";
  missing: Requirement[];
};
export type FieldView = {
  key: PlatformKey;
  format: string;
  source: "panel" | "env" | "none";
  secret: boolean;
  value: string | null;
  unreadable: boolean;
};

const stateIcon = { ready: CheckCircle2Icon, partial: CircleDashedIcon, off: CircleSlashIcon } as const;
const stateTone = { ready: "success", partial: "warning", off: "info" } as const;
const sourceTone = { panel: "success", env: "info", none: "warning" } as const;

function usePlatformForm() {
  return useActionState(savePlatformSettingsAction, { status: "idle" } as PlatformFormState);
}

function SaveRow({ state, pending, enabled, label, copy }: { state: PlatformFormState; pending: boolean; enabled: boolean; label: string; copy: PlatformCopy }) {
  const message = state.status === "idle" ? null : state.status === "invalid" && state.field ? `${copy.status.invalid} ${copy.fields[state.field].label}` : copy.status[state.status];
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button type="submit" disabled={!enabled || pending}>
        <SaveIcon />
        {pending ? copy.saving : label}
      </Button>
      {message ? <FormStatus tone={statusTone(state.status)} className="flex-1">{message}</FormStatus> : null}
    </div>
  );
}

export function RequirementList({ items, label }: { items: Requirement[]; label: string }) {
  if (!items.length) return null;
  return (
    <p className="mt-2 text-xs leading-5 break-words text-muted-foreground">
      {label}:{" "}
      {items.map((item, index) => (
        <span key={item.name}>
          {index ? ", " : ""}
          {item.href ? <a className="underline underline-offset-2 hover:text-foreground" href={item.href}>{item.label}</a> : <code className="font-mono">{item.label}</code>}
        </span>
      ))}
    </p>
  );
}

export function ModulesForm({ modules, statusLabels, copy, enabled }: { modules: ModuleView[]; statusLabels: Record<ModuleView["state"], string>; copy: PlatformCopy; enabled: boolean }) {
  const [state, action, pending] = usePlatformForm();
  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="group" value={"modules" satisfies PlatformGroup} />
      <ul className="grid gap-3 md:grid-cols-2">
        {modules.map((module) => {
          const Icon = stateIcon[module.state];
          const field = copy.fields[module.key];
          return (
            <li key={module.key} className={cn("rounded-xl border border-border p-4 transition-colors", module.checked && "bg-muted/30")}>
              <label className="flex cursor-pointer gap-3">
                <input type="checkbox" name={module.key} defaultChecked={module.checked} disabled={!enabled} className="mt-1 size-4 shrink-0 accent-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{field.label}</span>
                    <Badge tone={stateTone[module.state]}><Icon className="size-3" aria-hidden="true" />{statusLabels[module.state]}</Badge>
                  </span>
                  <span className="mt-1 block text-sm leading-6 text-muted-foreground">{field.help}</span>
                </span>
              </label>
              <div className="pl-7">
                {module.checked ? <RequirementList items={module.missing} label={copy.modules.requires} /> : null}
                {module.source === "env" ? <p className="mt-2 text-xs text-muted-foreground">{copy.modules.fromEnv}</p> : null}
              </div>
            </li>
          );
        })}
      </ul>
      <SaveRow state={state} pending={pending} enabled={enabled} label={copy.modules.save} copy={copy} />
    </form>
  );
}

export function CredentialsForm({ group, sections, copy, enabled }: { group: PlatformGroup; sections: Array<{ id: string; title: string; fields: FieldView[] }>; copy: PlatformCopy; enabled: boolean }) {
  const [state, action, pending] = usePlatformForm();
  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="group" value={group} />
      {sections.map((section) => (
        <fieldset key={section.id} className="space-y-4 rounded-xl border border-border p-5">
          {sections.length > 1 ? <legend className="px-2 text-sm font-semibold">{section.title}</legend> : null}
          <div className="grid gap-4 md:grid-cols-2">
            {section.fields.map((field) => <Field key={field.key} field={field} copy={copy} enabled={enabled} invalid={state.status === "invalid" && state.field === field.key} />)}
          </div>
        </fieldset>
      ))}
      <SaveRow state={state} pending={pending} enabled={enabled} label={copy.save} copy={copy} />
    </form>
  );
}

function Field({ field, copy, enabled, invalid }: { field: FieldView; copy: PlatformCopy; enabled: boolean; invalid: boolean }) {
  const text = copy.fields[field.key];
  const id = `setting-${field.key}`;
  const multiline = field.format === "pem" || field.format === "keys";
  const placeholder = field.secret
    ? copy.secretPlaceholder[field.source]
    : field.source === "env" && field.value ? `${copy.envPlaceholder} ${field.value}` : "";
  const common = {
    id,
    name: field.key,
    disabled: !enabled,
    placeholder,
    autoComplete: "off",
    spellCheck: false,
    "aria-invalid": invalid || undefined,
    "aria-describedby": text.help ? `${id}-help` : undefined,
    className: cn(fieldClassName, "font-mono text-sm", invalid && "border-destructive"),
  } as const;

  return (
    <div className={cn("space-y-1.5", multiline && "md:col-span-2")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium">{text.label}</label>
        <Badge tone={sourceTone[field.source]}>{copy.source[field.source]}</Badge>
      </div>
      {multiline ? (
        <textarea {...common} rows={field.format === "pem" ? 6 : 3} maxLength={8_000} />
      ) : (
        <input
          {...common}
          type={field.secret ? "password" : field.format === "email" ? "email" : field.format === "url" ? "url" : "text"}
          defaultValue={field.secret || field.source !== "panel" ? undefined : field.value ?? undefined}
          maxLength={field.secret ? 2_000 : 500}
        />
      )}
      {text.help ? <p id={`${id}-help`} className="text-xs leading-5 text-muted-foreground">{text.help}</p> : null}
      {field.unreadable ? <p className="text-xs leading-5 text-amber-600 dark:text-amber-400">{copy.unreadable}</p> : null}
      {field.source === "panel" ? (
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" name={`${field.key}:clear`} disabled={!enabled} className="accent-foreground" />
          {copy.clear}
        </label>
      ) : null}
    </div>
  );
}
