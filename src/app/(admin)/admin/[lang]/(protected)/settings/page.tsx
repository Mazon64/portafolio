import { CheckCircle2Icon, CircleDashedIcon, CircleSlashIcon } from "lucide-react";

import { Badge, FormStatus, PageHeader, SectionCard } from "@/components/admin/ui";
import { isCmsWriteEnabled } from "@/config/env";
import { getAdminAiSettings } from "@/data/admin/ai-settings";
import { adminCopy } from "@/i18n/admin";
import { hasLocale } from "@/i18n/config";
import { getCapabilities } from "@/lib/system/capabilities";
import { AiSettingsForm } from "./ai-settings-form";

const stateIcon = { ready: CheckCircle2Icon, partial: CircleDashedIcon, off: CircleSlashIcon } as const;
const stateTone = { ready: "success", partial: "warning", off: "info" } as const;

export default async function AdminSettingsPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) return null;
  const copy = adminCopy[lang];
  const settings = copy.settings;
  const [ai, capabilities] = await Promise.all([getAdminAiSettings(), Promise.resolve(getCapabilities())]);
  const enabled = isCmsWriteEnabled() && ai.available;

  return (
    <div className="space-y-8">
      <PageHeader eyebrow={settings.eyebrow} title={settings.title} description={settings.description} />

      <SectionCard id="status" title={settings.statusTitle} description={settings.statusDescription}>
        <ul className="grid gap-3 md:grid-cols-2">
          {capabilities.map((capability) => {
            const Icon = stateIcon[capability.state];
            const label = settings.capabilities[capability.key];
            return (
              <li key={capability.key} className="flex gap-3 rounded-xl border border-border p-4">
                <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">{label.title}</p>
                    <Badge tone={stateTone[capability.state]}>{settings[capability.state]}</Badge>
                  </div>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">{label.description}</p>
                  {capability.flag ? (
                    <p className="mt-2 text-xs text-muted-foreground">{settings.flagOff} <code className="font-mono">{capability.flag}</code></p>
                  ) : null}
                  {capability.missing.length ? (
                    <p className="mt-2 text-xs break-words text-muted-foreground">
                      {settings.missing}: {capability.missing.map((name) => <code key={name} className="mr-1 font-mono">{name}</code>)}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </SectionCard>

      <SectionCard id="ai" title={settings.aiTitle} description={settings.aiDescription}>
        {!ai.available ? <FormStatus tone="warning" className="mb-6">{settings.status.unavailable}</FormStatus> : null}
        {ai.providers.length === 0 ? <FormStatus tone="warning">{settings.aiNone}</FormStatus> : <AiSettingsForm settings={ai} copy={settings} enabled={enabled} />}
        <div className="mt-8 rounded-xl border border-border bg-muted/40 p-5">
          <p className="text-sm font-semibold">{settings.claudeCodeTitle}</p>
          <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{settings.claudeCodeDescription}</p>
        </div>
      </SectionCard>
    </div>
  );
}
