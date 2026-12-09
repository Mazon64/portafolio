"use client";

import { SaveIcon } from "lucide-react";
import { useActionState, useState } from "react";

import { fieldClassName, FormStatus, statusTone } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import type { AdminAiSettings } from "@/data/admin/ai-settings";
import type { AdminCopy } from "@/i18n/admin";
import type { AiProvider } from "@/lib/ai/providers";
import { aiEfforts, aiTasks, type AiTask } from "@/lib/ai/tasks";
import { saveAiSettingsAction } from "./actions";

type SettingsCopy = AdminCopy["settings"];

export function AiSettingsForm({ settings, copy, enabled }: { settings: AdminAiSettings; copy: SettingsCopy; enabled: boolean }) {
  const [state, action, pending] = useActionState(saveAiSettingsAction, { status: "idle" as const, updatedAt: settings.updatedAt });
  const message = state.status === "idle" ? null : copy.status[state.status];

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="updatedAt" value={state.updatedAt ?? ""} />
      <div className="grid gap-5 lg:grid-cols-2">
        {aiTasks.map((task) => (
          <TaskFields key={task} task={task} settings={settings} copy={copy} enabled={enabled} />
        ))}
      </div>
      <p className="text-sm leading-6 text-muted-foreground">{copy.embeddingsNote}</p>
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

function TaskFields({ task, settings, copy, enabled }: { task: AiTask; settings: AdminAiSettings; copy: SettingsCopy; enabled: boolean }) {
  const saved = settings.tasks[task];
  const available = settings.providers.map((item) => item.provider);
  const initial: AiProvider = saved && available.includes(saved.provider) ? saved.provider : available[0]!;
  const [provider, setProvider] = useState<AiProvider>(initial);
  const defaultModel = settings.providers.find((item) => item.provider === provider)?.defaultModel ?? "";
  const id = (name: string) => `${task}-${name}`;

  return (
    <fieldset className="space-y-4 rounded-xl border border-border p-5">
      <legend className="px-2 text-sm font-semibold">{copy.tasks[task].title}</legend>
      <p className="text-sm leading-6 text-muted-foreground">{copy.tasks[task].description}</p>
      <label className="block text-sm font-medium" htmlFor={id("provider")}>
        {copy.provider}
        <select id={id("provider")} name={`${task}Provider`} value={provider} onChange={(event) => setProvider(event.target.value as AiProvider)} disabled={!enabled} className={fieldClassName}>
          {available.map((item) => (
            <option key={item} value={item}>{copy.providers[item]}</option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium" htmlFor={id("model")}>
        {copy.model}
        <input
          key={provider}
          id={id("model")}
          name={`${task}Model`}
          defaultValue={saved?.provider === provider ? saved.model ?? "" : ""}
          placeholder={defaultModel}
          maxLength={120}
          pattern="[\w.:/\-]{1,120}"
          disabled={!enabled}
          className={fieldClassName}
        />
        <span className="mt-1.5 block text-xs font-normal text-muted-foreground">{copy.modelHint} <code className="font-mono">{defaultModel || "—"}</code></span>
      </label>
      {provider === "anthropic" ? (
        <label className="block text-sm font-medium" htmlFor={id("effort")}>
          {copy.effort}
          <select id={id("effort")} name={`${task}Effort`} defaultValue={saved?.effort ?? settings.defaultEffort} disabled={!enabled} className={fieldClassName}>
            {aiEfforts.map((effort) => (
              <option key={effort} value={effort}>{copy.efforts[effort]}</option>
            ))}
          </select>
          <span className="mt-1.5 block text-xs font-normal text-muted-foreground">{copy.effortHint}</span>
        </label>
      ) : null}
    </fieldset>
  );
}
