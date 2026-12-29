import { BellRingIcon, ClipboardListIcon, SearchIcon } from "lucide-react";
import Link from "next/link";
import { z } from "zod";

import { CreatePanel } from "@/components/admin/record-list";
import { EmptyState, fieldButtonClassName, fieldClassName } from "@/components/admin/ui";
import { formatDate, Meta, requestTime, ScoreBadge } from "@/components/admin/jobs/job-ui";
import { ManualApplicationForm } from "@/components/admin/jobs/manual-application-form";
import { Button } from "@/components/ui/button";
import { listApplications, type ApplicationSummary } from "@/data/jobs";
import { adminCopy, type AdminCopy } from "@/i18n/admin";
import { hasLocale, type Locale } from "@/i18n/config";
import { activeApplicationStatuses } from "@/lib/jobs/schemas";

export default async function ApplicationsPage({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ lang }, query] = await Promise.all([params, searchParams]);
  if (!hasLocale(lang)) return null;
  const copy = adminCopy[lang].jobs;
  const q = z.string().trim().max(120).catch("").parse(query.q ?? "");
  const applications = await listApplications({ query: q || undefined });
  const closed = applications.filter((item) => !activeApplicationStatuses.includes(item.status));
  const now = requestTime();

  return (
    <div className="space-y-5">
        <CreatePanel label={copy.applications.newTitle} open={false}>
          <p className="mb-5 max-w-2xl text-sm leading-6 text-muted-foreground">{copy.applications.newDescription}</p>
          <ManualApplicationForm locale={lang} />
        </CreatePanel>
        <form className="flex gap-3">
          <label className="flex-1 text-sm font-medium">
            <span className="sr-only">{copy.applications.search}</span>
            <input name="q" defaultValue={q} placeholder={copy.opportunities.query} className={`${fieldClassName} mt-0!`} />
          </label>
          <Button type="submit" variant="outline" className={fieldButtonClassName}><SearchIcon />{copy.applications.search}</Button>
        </form>
        {applications.length === 0 ? (
          <EmptyState icon={<ClipboardListIcon />} title={copy.applications.emptyTitle} description={copy.applications.emptyDescription} />
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {activeApplicationStatuses.map((status) => {
                const items = applications.filter((item) => item.status === status);
                return (
                  <section key={status} aria-labelledby={`column-${status}`} className="rounded-2xl bg-muted/50 p-2.5">
                    <h2 id={`column-${status}`} className="flex scroll-mt-32 items-center justify-between px-1.5 pt-0.5 pb-3 text-sm font-semibold">
                      {copy.applicationStatuses[status]}
                      <span className="rounded-full bg-background px-2 py-0.5 font-mono text-xs text-muted-foreground">{items.length}</span>
                    </h2>
                    {items.length ? (
                      <ul className="space-y-2">
                        {items.map((item) => <ApplicationCard key={item.id} item={item} locale={lang} copy={copy} now={now} />)}
                      </ul>
                    ) : <p aria-hidden="true" className="rounded-xl border border-dashed border-border py-5 text-center text-sm text-muted-foreground">–</p>}
                  </section>
                );
              })}
            </div>
            {closed.length ? (
              <details className="rounded-2xl border border-border p-4">
                <summary className="cursor-pointer text-sm font-semibold">{copy.applications.closed} <span className="font-mono text-xs text-muted-foreground">{closed.length}</span></summary>
                <ul className="mt-4 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                  {closed.map((item) => <ApplicationCard key={item.id} item={item} locale={lang} copy={copy} now={now} showStatus />)}
                </ul>
              </details>
            ) : null}
          </>
        )}
    </div>
  );
}

function ApplicationCard({ item, locale, copy, now, showStatus = false }: { item: ApplicationSummary; locale: Locale; copy: AdminCopy["jobs"]; now: number; showStatus?: boolean }) {
  const due = item.nextFollowUpAt && new Date(item.nextFollowUpAt).getTime() <= now && (item.status === "applied" || item.status === "in_process");
  return (
    <li>
      <Link href={`/admin/${locale}/jobs/applications/${item.id}`} className="block rounded-xl border border-border bg-card p-3.5 transition-[border-color,translate,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-foreground/30 hover:shadow-md hover:shadow-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="line-clamp-2 text-sm leading-5 font-medium">{item.role}</p>
            <p className="mt-0.5 truncate text-sm text-muted-foreground">{item.company}</p>
          </div>
          {item.score !== null ? <ScoreBadge score={item.score} label="" /> : null}
        </div>
        <div className="mt-3 text-xs">
          <Meta items={[showStatus && copy.applicationStatuses[item.status], item.channel && copy.channels[item.channel], item.documents > 0 && copy.applications.documents(item.documents), item.appliedAt ? `${copy.applications.appliedOn} ${formatDate(item.appliedAt, locale)}` : `${copy.applications.updated} ${formatDate(item.updatedAt, locale)}`]} />
        </div>
        {due ? <p className="mt-3 flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-2 py-1.5 text-xs font-medium text-amber-900 dark:text-amber-200"><BellRingIcon className="size-3.5" aria-hidden="true" />{copy.applications.followUpDue}</p> : null}
      </Link>
    </li>
  );
}
