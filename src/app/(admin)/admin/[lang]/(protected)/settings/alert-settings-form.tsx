"use client";

import { BellIcon, SaveIcon, SendIcon } from "lucide-react";
import { useActionState } from "react";

import { fieldClassName, FormStatus, statusTone } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import type { AdminCopy } from "@/i18n/admin";
import { alertTypes, minScoreRange, modesFor, type AlertPreferences } from "@/lib/notifications/preferences";
import { sendAlertCheckAction, saveAlertSettingsAction } from "./alert-actions";

type AlertsCopy = AdminCopy["settings"]["alerts"];
export type AlertSettingsView = { locale: "es" | "en"; minScore: number; preferences: AlertPreferences; updatedAt: string | null };

export function AlertSettingsForm({ settings, copy, enabled }: { settings: AlertSettingsView; copy: AlertsCopy; enabled: boolean }) {
  const [state, action, pending] = useActionState(saveAlertSettingsAction, { status: "idle" as const, updatedAt: settings.updatedAt });
  const message = state.status === "idle" ? null : copy.status[state.status];
  // React resets the fields after saving; they come back with what was saved.
  const values = state.saved ?? settings;
  // Dates inside the emails follow the time zone of the browser that saved them.
  const submit = (formData: FormData) => {
    formData.set("timeZone", Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
    action(formData);
  };

  return (
    <form action={submit} className="space-y-6">
      <input type="hidden" name="updatedAt" value={state.updatedAt ?? ""} />
      <ul key={state.updatedAt ?? "new"} className="divide-y divide-border rounded-xl border border-border">
        {alertTypes.map((type) => (
          <li key={type} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_14rem] sm:items-center">
            <label htmlFor={`alert-${type}`} className="block">
              <span className="block text-sm font-medium">{copy.types[type].title}</span>
              <span className="mt-0.5 block text-sm leading-6 text-muted-foreground">{copy.types[type].description}</span>
            </label>
            <select id={`alert-${type}`} name={type} defaultValue={values.preferences[type]} disabled={!enabled} className={fieldClassName}>
              {modesFor(type).map((mode) => (
                <option key={mode} value={mode}>{copy.modes[mode]}</option>
              ))}
            </select>
          </li>
        ))}
      </ul>
      <div key={`${state.updatedAt ?? "new"}-general`} className="grid gap-5 sm:grid-cols-2">
        <label className="block text-sm font-medium" htmlFor="alert-min-score">
          {copy.minScore}
          <input id="alert-min-score" name="minScore" type="number" min={minScoreRange.min} max={minScoreRange.max} step={5} defaultValue={values.minScore} disabled={!enabled} className={fieldClassName} />
        </label>
        <label className="block text-sm font-medium" htmlFor="alert-locale">
          {copy.language}
          <select id="alert-locale" name="locale" defaultValue={values.locale} disabled={!enabled} className={fieldClassName}>
            <option value="es">{copy.languages.es}</option>
            <option value="en">{copy.languages.en}</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={!enabled || pending}>
          <SaveIcon />
          {pending ? copy.saving : copy.save}
        </Button>
        {message ? <FormStatus tone={statusTone(state.status)} className="flex-1">{message}</FormStatus> : null}
      </div>
    </form>
  );
}

export function AlertChecks({ copy, enabled }: { copy: AlertsCopy; enabled: boolean }) {
  const [state, action, pending] = useActionState(sendAlertCheckAction, { status: "idle" as const });
  const message = state.status === "idle" ? null : copy.checkStatus[state.status];
  const targets = [
    { target: "alerts", label: copy.checks.alerts, icon: BellIcon },
    { target: "applications", label: copy.checks.applications, icon: SendIcon },
    { target: "digest", label: copy.checks.digest, icon: SendIcon },
  ] as const;

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-base font-semibold">{copy.checks.title}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{copy.checks.description}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {targets.map(({ target, label, icon: Icon }) => (
          <form key={target} action={action}>
            <input type="hidden" name="target" value={target} />
            <Button type="submit" size="sm" variant="outline" disabled={!enabled || pending}>
              <Icon />
              {pending ? copy.checks.sending : label}
            </Button>
          </form>
        ))}
      </div>
      {message ? <FormStatus tone={state.status === "sent" ? "success" : state.status === "empty" ? "info" : "error"}>{message}</FormStatus> : null}
    </div>
  );
}
