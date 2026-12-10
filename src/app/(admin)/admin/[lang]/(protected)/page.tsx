import {
  AlertTriangleIcon,
  ArrowRightIcon,
  BracesIcon,
  BriefcaseBusinessIcon,
  CheckCircle2Icon,
  CircleIcon,
  FilesIcon,
  FolderKanbanIcon,
  GraduationCapIcon,
  MessagesSquareIcon,
  PaletteIcon,
  Settings2Icon,
  TargetIcon,
  UserRoundIcon,
} from "lucide-react";
import Link from "next/link";

import { PageHeader, SectionCard } from "@/components/admin/ui";
import { isJobSearchEnabled } from "@/lib/platform/features";
import { getDashboardSummary } from "@/data/admin/dashboard";
import { jobSearchOverview } from "@/data/jobs";
import { applicationStatuses } from "@/lib/jobs/schemas";
import { adminCopy } from "@/i18n/admin";
import { hasLocale } from "@/i18n/config";

const modules = [
  { key: "profile", path: "/profile", icon: UserRoundIcon },
  { key: "experience", path: "/experience", icon: BriefcaseBusinessIcon },
  { key: "education", path: "/education", icon: GraduationCapIcon },
  { key: "skills", path: "/skills", icon: BracesIcon },
  { key: "projects", path: "/projects", icon: FolderKanbanIcon },
  { key: "appearance", path: "/site", icon: PaletteIcon },
  { key: "jobs", path: "/jobs", icon: TargetIcon },
  { key: "documents", path: "/documents", icon: FilesIcon },
  { key: "conversations", path: "/conversations", icon: MessagesSquareIcon },
  { key: "settings", path: "/settings", icon: Settings2Icon },
] as const;

export default async function AdminDashboardPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!hasLocale(lang)) return null;
  const copy = adminCopy[lang];
  const dashboard = copy.dashboard;
  const jobsEnabled = await isJobSearchEnabled();
  const [summary, jobs] = await Promise.all([getDashboardSummary(), jobsEnabled ? jobSearchOverview() : Promise.resolve(null)]);
  const jobsCopy = copy.jobs;
  const home = `/admin/${lang}`;
  const completed = summary.setup.filter((step) => step.done).length;
  const progress = Math.round((completed / summary.setup.length) * 100);
  const attention = [
    summary.attention.readOnly ? { text: dashboard.attention.readOnly, path: "/settings" } : null,
    summary.attention.missingAi ? { text: dashboard.attention.missingAi, path: "/settings" } : null,
    summary.attention.staleDocuments ? { text: `${summary.attention.staleDocuments} ${dashboard.attention.staleDocuments}`, path: "/documents" } : null,
    summary.attention.syncErrors ? { text: `${summary.attention.syncErrors} ${dashboard.attention.syncErrors}`, path: "/projects" } : null,
    jobs?.followUps ? { text: `${jobs.followUps} ${dashboard.attention.followUps}`, path: "/jobs/applications" } : null,
    jobs?.pendingMail ? { text: `${jobs.pendingMail} ${dashboard.attention.pendingMail}`, path: "/jobs/inbox" } : null,
    jobs?.newMatches ? { text: `${jobs.newMatches} ${dashboard.attention.newMatches}`, path: "/jobs?min=70" } : null,
  ].filter((item) => item !== null);

  return (
    <div className="space-y-8">
      <PageHeader eyebrow={dashboard.eyebrow} title={dashboard.title} description={dashboard.description} />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <SectionCard id="setup" title={dashboard.setupTitle} description={completed === summary.setup.length ? dashboard.setupDone : dashboard.setupDescription}>
          <div className="flex items-center gap-4">
            <div
              className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              aria-label={`${progress}% ${dashboard.progress}`}
            >
              <div className="h-full rounded-full bg-foreground transition-[width]" style={{ width: `${progress}%` }} />
            </div>
            <span className="font-mono text-xs text-muted-foreground">{completed}/{summary.setup.length}</span>
          </div>
          <ul className="mt-5 divide-y divide-border">
            {summary.setup.map((step) => (
              <li key={step.step}>
                <Link href={`${home}${step.path}`} className="group flex items-center gap-3 py-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {step.done ? (
                    <CheckCircle2Icon className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  ) : (
                    <CircleIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  )}
                  <span className={step.done ? "text-muted-foreground line-through decoration-muted-foreground/40" : "font-medium"}>
                    {dashboard.setup[step.step]}
                  </span>
                  <ArrowRightIcon className="ml-auto size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </SectionCard>

        <SectionCard id="attention" title={dashboard.attentionTitle}>
          {attention.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <CheckCircle2Icon className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              {dashboard.attentionEmpty}
            </p>
          ) : (
            <ul className="space-y-3">
              {attention.map((item) => (
                <li key={item.text}>
                  <Link href={`${home}${item.path}`} className="flex items-start gap-3 rounded-xl border border-amber-700/20 bg-amber-700/10 px-4 py-3 text-sm leading-6 text-amber-950 transition-colors hover:bg-amber-700/15 dark:text-amber-100">
                    <AlertTriangleIcon className="mt-1 size-4 shrink-0" aria-hidden="true" />
                    {item.text}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      {jobs?.available ? (
        <SectionCard id="funnel" title={dashboard.funnelTitle}>
          {Object.values(jobs.funnel).some(Boolean) ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
              {applicationStatuses.map((status) => (
                <li key={status}>
                  <Link href={`${home}/jobs/applications`} className="block rounded-xl border border-border p-3 hover:bg-muted">
                    <p className="font-mono text-2xl font-semibold">{jobs.funnel[status] ?? 0}</p>
                    <p className="text-xs text-muted-foreground">{jobsCopy.applicationStatuses[status]}</p>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">{dashboard.funnelEmpty}</p>}
        </SectionCard>
      ) : null}

      <section aria-labelledby="modules-title">
        <h2 id="modules-title" className="text-lg font-semibold tracking-[-0.02em]">{dashboard.modulesTitle}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {modules.filter((module) => module.key !== "jobs" || jobsEnabled).map((module) => {
            const Icon = module.icon;
            return (
              <Link
                key={module.key}
                href={`${home}${module.path}`}
                className="group flex flex-col rounded-2xl border border-border bg-card p-5 text-card-foreground transition-colors hover:border-foreground/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex items-center justify-between">
                  <Icon className="size-5" aria-hidden="true" />
                  <ArrowRightIcon className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </div>
                <p className="mt-6 font-medium">{copy.navigation[module.key]}</p>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">{dashboard.modules[module.key]}</p>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
