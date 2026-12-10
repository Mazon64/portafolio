import { Badge, FormStatus, PageHeader, SectionCard } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { getSiteUrl, isCmsWriteEnabled } from "@/config/env";
import { listAccessTokens } from "@/data/access-tokens";
import { getAdminAiSettings } from "@/data/admin/ai-settings";
import { adminCopy } from "@/i18n/admin";
import { platformCopy, type PlatformCopy } from "@/i18n/admin/platform";
import { hasLocale } from "@/i18n/config";
import { requireAdmin } from "@/lib/auth/authorization";
import { isMcpEnabled } from "@/lib/platform/features";
import {
  describePlatformFields,
  fieldsOf,
  platformFields,
  platformKeys,
  platformSections,
  type CredentialGroup,
  type PlatformFlag,
} from "@/lib/platform/settings";
import { AI_PROVIDER, getModuleStatus, missingServerBasics, type Requirement as ModuleRequirement } from "@/lib/system/capabilities";
import { AiSettingsForm } from "./ai-settings-form";
import { CredentialsForm, ModulesForm, type FieldView, type ModuleView, type Requirement } from "./platform-forms";
import { revokeTokenAction } from "./token-actions";
import { TokenForm } from "./token-form";

const credentialGroups = Object.keys(platformSections) as CredentialGroup[];

// A missing setting links to the Settings section where it is configured.
function requirement(name: ModuleRequirement, copy: PlatformCopy): Requirement {
  if (name === AI_PROVIDER) return { name, label: copy.fields.AI_PROVIDER.label, href: "#ai" };
  const group = platformFields[name].group;
  const label = group === "modules" ? copy.fields[name].label : `${copy.fields[name].label} (${copy.nav[group]})`;
  return { name, label, href: `#${group}` };
}

export default async function AdminSettingsPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) return null;
  await requireAdmin();
  const copy = adminCopy[lang];
  const settings = copy.settings;
  const platform = platformCopy[lang];
  const mcpEnabled = await isMcpEnabled();
  const [ai, moduleStatus, fields, tokens] = await Promise.all([
    getAdminAiSettings(),
    getModuleStatus(),
    describePlatformFields(platformKeys),
    mcpEnabled ? listAccessTokens() : Promise.resolve([]),
  ]);
  const writable = isCmsWriteEnabled();
  const missingBasics = missingServerBasics();
  const byField = new Map(fields.map((field) => [field.key, field]));
  const mcp = settings.mcp;
  const endpoint = new URL("/api/mcp", getSiteUrl() ?? "http://localhost:3000").href;
  const date = (value: string) => new Intl.DateTimeFormat(lang, { dateStyle: "medium" }).format(new Date(value));

  const modules: ModuleView[] = (fieldsOf("modules") as PlatformFlag[]).map((key) => ({
    key,
    checked: byField.get(key)!.value === "true",
    state: moduleStatus[key].state,
    missing: moduleStatus[key].missing.map((name) => requirement(name, platform)),
  }));
  const groupFields = (group: CredentialGroup) =>
    platformSections[group].map((section) => ({
      id: section.id,
      title: platform.sections[section.id],
      fields: section.keys.map((key): FieldView => ({ ...byField.get(key)!, format: platformFields[key].format })),
    }));
  const navigation = [
    ["modules", platform.nav.modules],
    ...credentialGroups.map((group) => [group, platform.nav[group]] as const),
    ["mcp", platform.nav.mcp],
  ] as const;

  return (
    <div className="space-y-8">
      <PageHeader eyebrow={settings.eyebrow} title={settings.title} description={settings.description} />

      <nav aria-label={settings.title} className="flex flex-wrap gap-2">
        {navigation.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="rounded-full border border-border px-3 py-1 text-sm text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground">{label}</a>
        ))}
      </nav>

      {!writable ? <FormStatus tone="warning">{platform.modules.writesOff}</FormStatus> : null}
      {missingBasics.length ? (
        <FormStatus tone="warning">
          <span className="font-medium">{platform.server.title}</span>
          {missingBasics.map((basic) => <span key={basic} className="mt-1 block">{platform.server[basic]}</span>)}
        </FormStatus>
      ) : null}

      <SectionCard id="modules" title={platform.modules.title} description={platform.modules.description}>
        <ModulesForm modules={modules} statusLabels={{ ready: settings.ready, partial: settings.partial, off: settings.off }} copy={platform} enabled={writable} />
      </SectionCard>

      {credentialGroups.map((group) => (
        <SectionCard key={group} id={group} title={platform.groups[group].title} description={platform.groups[group].description}>
          <CredentialsForm group={group} sections={groupFields(group)} copy={platform} enabled={writable} />
          {group === "ai" ? (
            <div className="mt-8 space-y-6 border-t border-border pt-8">
              <div>
                <h3 className="text-base font-semibold">{settings.aiTitle}</h3>
                <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">{settings.aiDescription}</p>
              </div>
              {!ai.available ? <FormStatus tone="warning">{settings.status.unavailable}</FormStatus> : null}
              {ai.providers.length === 0 ? <FormStatus tone="info">{settings.aiNone}</FormStatus> : <AiSettingsForm settings={ai} copy={settings} enabled={writable && ai.available} />}
            </div>
          ) : null}
        </SectionCard>
      ))}

      <SectionCard id="mcp" title={mcp.title} description={mcp.description}>
        {!mcpEnabled ? <FormStatus tone="info">{mcp.disabled}</FormStatus> : tokens === null ? <FormStatus tone="warning">{mcp.unavailable}</FormStatus> : (
          <div className="space-y-6">
            <TokenForm copy={mcp} endpoint={endpoint} />
            <p className="text-sm text-muted-foreground">{mcp.skills}</p>
            {tokens.length ? (
              <ul className="divide-y divide-border">
                {tokens.map((token) => (
                  <li key={token.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <div>
                      <p className="flex items-center gap-2 font-medium">{token.name}{token.revokedAt ? <Badge tone="info">{mcp.revoked}</Badge> : null}</p>
                      <p className="text-xs text-muted-foreground">{mcp.lastUsed}: {token.lastUsedAt ? date(token.lastUsedAt) : mcp.never}{token.expiresAt ? ` · ${mcp.expires} ${date(token.expiresAt)}` : ""}</p>
                    </div>
                    {!token.revokedAt ? (
                      <form action={revokeTokenAction}>
                        <input type="hidden" name="id" value={token.id} />
                        <Button type="submit" size="sm" variant="ghost">{mcp.revoke}</Button>
                      </form>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted-foreground">{mcp.none}</p>}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
