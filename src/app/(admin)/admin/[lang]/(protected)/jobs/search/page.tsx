import Link from "next/link";

import { formatDate } from "@/components/admin/jobs/job-ui";
import { SearchProfileForm, SourceForm } from "@/components/admin/jobs/search-forms";
import { Badge, SectionCard } from "@/components/admin/ui";
import { SubmitButton } from "@/components/admin/submit-button";
import { buttonVariants } from "@/components/ui/button";
import { listJobSources, readJobSearchProfile } from "@/data/jobs";
import { adminCopy } from "@/i18n/admin";
import { hasLocale } from "@/i18n/config";
import { deleteSourceAction, toggleSourceAction } from "../actions";

export default async function JobSearchSettingsPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) return null;
  const copy = adminCopy[lang].jobs;
  const s = copy.search;
  const [profile, sources] = await Promise.all([readJobSearchProfile(), listJobSources()]);
  return (
    <div className="space-y-6">
      <SectionCard id="profile" title={s.profileTitle} description={s.profileDescription}>
        <SearchProfileForm locale={lang} profile={profile} />
      </SectionCard>
      <SectionCard id="sources" title={s.sourcesTitle} description={s.sourcesDescription}>
        {sources.length ? (
          <ul className="mb-6 divide-y divide-border">
            {sources.map((source) => (
              <li key={source.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-medium">{source.label}<Badge tone={source.enabled ? "success" : "info"}>{source.enabled ? s.enabled : s.paused}</Badge></p>
                  <p className="truncate text-xs text-muted-foreground">{s.sourceKinds[source.kind]} · {source.identifier} · {s.opportunities(source.opportunities)}{source.lastFetchedAt ? ` · ${s.lastFetched} ${formatDate(source.lastFetchedAt, lang, true)}` : ""}</p>
                  {source.lastError ? <p className="mt-1 text-xs text-destructive">{source.lastError}</p> : null}
                </div>
                <div className="flex gap-2">
                  <form action={toggleSourceAction}>
                    <input type="hidden" name="lang" value={lang} />
                    <input type="hidden" name="id" value={source.id} />
                    <input type="hidden" name="enabled" value={String(!source.enabled)} />
                    <SubmitButton size="sm" variant="outline">{source.enabled ? s.pause : s.resume}</SubmitButton>
                  </form>
                  <form action={deleteSourceAction}>
                    <input type="hidden" name="lang" value={lang} />
                    <input type="hidden" name="id" value={source.id} />
                    <SubmitButton size="sm" variant="ghost">{s.remove}</SubmitButton>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="mb-6 text-sm text-muted-foreground">{s.noSources}</p>}
        <SourceForm locale={lang} />
      </SectionCard>
      <SectionCard title={s.mcpTitle} description={s.mcpDescription}>
        <Link href={`/admin/${lang}/settings#mcp`} className={buttonVariants({ variant: "outline" })}>{s.mcpLink}</Link>
      </SectionCard>
    </div>
  );
}
