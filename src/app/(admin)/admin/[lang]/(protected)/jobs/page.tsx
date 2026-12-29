import { ArrowUpRightIcon, BriefcaseBusinessIcon, SearchIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { z } from "zod";

import { SubmitButton } from "@/components/admin/submit-button";
import { EmptyState, SectionCard, fieldButtonClassName, fieldClassName } from "@/components/admin/ui";
import { formatDate, Meta, ScoreRing } from "@/components/admin/jobs/job-ui";
import { ImportOpportunityForm, RunDiscoveryForm } from "@/components/admin/jobs/opportunity-tools";
import { Button, buttonVariants } from "@/components/ui/button";
import { listOpportunities, type OpportunitySummary } from "@/data/jobs";
import { adminCopy, type AdminCopy } from "@/i18n/admin";
import { hasLocale, type Locale } from "@/i18n/config";
import { opportunityStatuses } from "@/lib/jobs/schemas";
import { prepareApplicationAction, setOpportunityStatusAction } from "./actions";

const filtersSchema = z.object({
  status: z.enum([...opportunityStatuses, "open"]).catch("open"),
  q: z.string().trim().max(120).catch(""),
  min: z.coerce.number().int().min(0).max(100).catch(0),
  page: z.coerce.number().int().min(1).catch(1),
});

export default async function OpportunitiesPage({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ lang }, query] = await Promise.all([params, searchParams]);
  if (!hasLocale(lang)) return null;
  const copy = adminCopy[lang].jobs;
  const filters = filtersSchema.parse({ status: query.status ?? "open", q: query.q ?? "", min: query.min ?? 0, page: query.page ?? 1 });
  const result = await listOpportunities({ status: filters.status, query: filters.q || undefined, minScore: filters.min || undefined }, filters.page);
  const pageHref = (page: number) => `?${new URLSearchParams({ status: filters.status, q: filters.q, min: String(filters.min), page: String(page) })}`;

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-5">
        <form className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] 2xl:grid-cols-[minmax(0,1fr)_auto_auto_auto]" aria-label={copy.opportunities.filters}>
          <label className="col-span-full text-sm font-medium 2xl:col-span-1">
            <span className="sr-only">{copy.opportunities.query}</span>
            <input name="q" defaultValue={filters.q} placeholder={copy.opportunities.query} className={`${fieldClassName} mt-0!`} />
          </label>
          <label className="text-sm font-medium">
            <span className="sr-only">{copy.detail.status}</span>
            <select name="status" defaultValue={filters.status} className={`${fieldClassName} mt-0!`}>
              {(["open", ...opportunityStatuses] as const).map((status) => <option key={status} value={status}>{copy.opportunityStatuses[status]}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium">
            <span className="sr-only">{copy.opportunities.minScore}</span>
            <select name="min" defaultValue={String(filters.min)} className={`${fieldClassName} mt-0!`}>
              <option value="0">{copy.opportunities.minScore}: {copy.opportunities.any}</option>
              {[50, 65, 75, 85].map((value) => <option key={value} value={value}>{copy.opportunities.minScore}: {value}+</option>)}
            </select>
          </label>
          <Button type="submit" variant="outline" className={`${fieldButtonClassName} col-span-2 sm:col-span-1`}><SearchIcon />{copy.opportunities.apply}</Button>
        </form>

        {result.items.length === 0 ? (
          <EmptyState icon={<BriefcaseBusinessIcon />} title={copy.opportunities.emptyTitle} description={copy.opportunities.emptyDescription} />
        ) : (
          <ul className="space-y-3">
            {result.items.map((item) => <OpportunityCard key={item.id} item={item} locale={lang} copy={copy} />)}
          </ul>
        )}

        {result.pages > 1 ? (
          <nav className="flex items-center justify-between gap-3 text-sm" aria-label={copy.opportunities.page(result.page, result.pages)}>
            <Link aria-disabled={result.page <= 1} href={pageHref(Math.max(1, result.page - 1))} className={buttonVariants({ variant: "ghost", size: "sm" })}><ChevronLeftIcon />{copy.opportunities.previous}</Link>
            <span className="text-muted-foreground">{copy.opportunities.page(result.page, result.pages)}</span>
            <Link aria-disabled={result.page >= result.pages} href={pageHref(Math.min(result.pages, result.page + 1))} className={buttonVariants({ variant: "ghost", size: "sm" })}>{copy.opportunities.next}<ChevronRightIcon /></Link>
          </nav>
        ) : null}
      </div>

      <aside className="space-y-4 xl:sticky xl:top-6">
        <SectionCard title={copy.opportunities.importTitle} description={copy.opportunities.importDescription}>
          <ImportOpportunityForm locale={lang} />
        </SectionCard>
        <SectionCard title={copy.opportunities.runTitle} description={copy.search.sourcesDescription}>
          <RunDiscoveryForm locale={lang} />
        </SectionCard>
      </aside>
    </div>
  );
}

function OpportunityCard({ item, locale, copy }: { item: OpportunitySummary; locale: Locale; copy: AdminCopy["jobs"] }) {
  return (
    <li className="rounded-2xl border border-border bg-card p-4 transition-[border-color,opacity] duration-300 hover:border-foreground/30 has-data-pending:opacity-60 sm:p-5">
      <div className="flex items-start gap-4">
        <ScoreRing score={item.match?.score} label={copy.opportunities.notScored} />
        <div className="min-w-0 flex-1">
          <Link href={`/admin/${locale}/jobs/opportunities/${item.id}`} className="font-semibold tracking-[-0.01em] hover:underline">
            {item.title}
          </Link>
          <p className="text-sm font-medium">{item.company}</p>
          <div className="mt-1">
            <Meta items={[item.location, copy.workModes[item.workMode], copy.portals[item.portal], item.salaryText, formatDate(item.postedAt ?? item.createdAt, locale)]} />
          </div>
          {item.match ? <p className="mt-3 text-sm leading-6 text-muted-foreground">{item.match.summary}</p> : null}
          <div className="mt-4 flex flex-wrap gap-2">
            {item.applicationId ? (
              <Link href={`/admin/${locale}/jobs/applications/${item.applicationId}`} className={buttonVariants({ size: "sm" })}>{copy.opportunities.openApplication}</Link>
            ) : (
              <form action={prepareApplicationAction}>
                <input type="hidden" name="lang" value={locale} />
                <input type="hidden" name="id" value={item.id} />
                <SubmitButton size="sm">{copy.opportunities.prepare}</SubmitButton>
              </form>
            )}
            {item.status !== "saved" && item.status !== "applied" ? <StatusButton id={item.id} locale={locale} status="saved" label={copy.opportunities.save} /> : null}
            {item.status !== "dismissed" && item.status !== "applied" ? <StatusButton id={item.id} locale={locale} status="dismissed" label={copy.opportunities.dismiss} /> : null}
            {item.status === "dismissed" ? <StatusButton id={item.id} locale={locale} status="saved" label={copy.opportunities.restore} /> : null}
            {item.url ? (
              <a href={item.url} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                {copy.opportunities.open}
                <ArrowUpRightIcon aria-hidden="true" />
              </a>
            ) : null}
          </div>
        </div>
      </div>
    </li>
  );
}

function StatusButton({ id, locale, status, label }: { id: string; locale: Locale; status: string; label: string }) {
  return (
    <form action={setOpportunityStatusAction}>
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <SubmitButton size="sm" variant="outline">{label}</SubmitButton>
    </form>
  );
}
