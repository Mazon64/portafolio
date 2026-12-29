import {
  AlertTriangleIcon,
  ArrowRightIcon,
  BellRingIcon,
  BracesIcon,
  BriefcaseBusinessIcon,
  CheckCircle2Icon,
  CircleIcon,
  FilesIcon,
  FolderKanbanIcon,
  GraduationCapIcon,
  MailIcon,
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
import { activeApplicationStatuses, applicationStatuses, type ApplicationStatusName } from "@/lib/jobs/schemas";
import { adminCopy } from "@/i18n/admin";
import { hasLocale } from "@/i18n/config";
import { cn } from "@/lib/utils";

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
    summary.attention.readOnly ? { text: dashboard.attention.readOnly, path: "/settings", icon: AlertTriangleIcon, problem: true } : null,
    summary.attention.missingAi ? { text: dashboard.attention.missingAi, path: "/settings#ai", icon: AlertTriangleIcon, problem: true } : null,
    summary.attention.syncErrors ? { text: dashboard.attention.syncErrors(summary.attention.syncErrors), path: "/projects", icon: AlertTriangleIcon, problem: true } : null,
    summary.attention.staleDocuments ? { text: dashboard.attention.staleDocuments(summary.attention.staleDocuments), path: "/documents", icon: FilesIcon, problem: false } : null,
    jobs?.followUps ? { text: dashboard.attention.followUps(jobs.followUps), path: "/jobs/applications", icon: BellRingIcon, problem: false } : null,
    jobs?.pendingMail ? { text: dashboard.attention.pendingMail(jobs.pendingMail), path: "/jobs/inbox", icon: MailIcon, problem: false } : null,
    jobs?.newMatches ? { text: dashboard.attention.newMatches(jobs.newMatches), path: "/jobs?min=70", icon: TargetIcon, problem: false } : null,
  ].filter((item) => item !== null);
  const setupDone = completed === summary.setup.length;
  // Pending steps first: the finished ones are only a record.
  const setup = [...summary.setup].sort((a, b) => Number(a.done) - Number(b.done));
  const funnel: Partial<Record<ApplicationStatusName, number>> = jobs?.funnel ?? {};
  const busiest = Math.max(1, ...activeApplicationStatuses.map((status) => funnel[status] ?? 0));
  const closed = applicationStatuses.filter((status) => !activeApplicationStatuses.includes(status) && funnel[status]);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={dashboard.eyebrow} title={dashboard.title} description={dashboard.description} />

      <div className={cn("grid items-start gap-6", !setupDone && "lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]")}>
        <SectionCard id="attention" title={dashboard.attentionTitle}>
          {attention.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <CheckCircle2Icon className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              {dashboard.attentionEmpty}
            </p>
          ) : (
            <ul className="-mx-2 -mb-2">
              {attention.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.text}>
                    <Link href={`${home}${item.path}`} className="group flex items-center gap-3 rounded-xl p-2 text-sm leading-6 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", item.problem ? "bg-amber-500/15 text-amber-800 dark:text-amber-200" : "bg-muted text-foreground")}>
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1 font-medium">{item.text}</span>
                      <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>

        {setupDone ? null : (
          <SectionCard id="setup" title={dashboard.setupTitle} description={dashboard.setupDescription}>
            <div className="flex items-center gap-4">
              <div
                className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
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
            <ul className="-mx-2 mt-3 -mb-2">
              {setup.map((step) => (
                <li key={step.step}>
                  <Link href={`${home}${step.path}`} className="group flex items-center gap-3 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11">
                    {step.done ? (
                      <CheckCircle2Icon className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    ) : (
                      <CircleIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    )}
                    <span className={step.done ? "text-muted-foreground line-through decoration-muted-foreground/40" : "font-medium"}>
                      {dashboard.setup[step.step]}
                    </span>
                    {step.done ? null : <ArrowRightIcon className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />}
                  </Link>
                </li>
              ))}
            </ul>
          </SectionCard>
        )}
      </div>

      {jobs?.available ? (
        <SectionCard
          id="funnel"
          title={dashboard.funnelTitle}
          actions={closed.length ? <p className="font-mono text-xs text-muted-foreground">{closed.map((status) => `${jobsCopy.applicationStatuses[status]} ${funnel[status]}`).join(" · ")}</p> : null}
        >
          {Object.values(funnel).some(Boolean) ? (
            <ol className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
              {activeApplicationStatuses.map((status) => {
                const count = funnel[status] ?? 0;
                return (
                  <li key={status}>
                    <Link href={`${home}/jobs/applications#column-${status}`} className="group block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <span className="block h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                        <span className="block h-full rounded-full bg-foreground" style={{ width: `${(count / busiest) * 100}%` }} />
                      </span>
                      <span className="mt-3 block text-3xl leading-none font-semibold tracking-[-0.04em] tabular-nums">{count}</span>
                      <span className="mt-1.5 block text-sm text-muted-foreground transition-colors group-hover:text-foreground">{jobsCopy.applicationStatuses[status]}</span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          ) : <p className="text-sm text-muted-foreground">{dashboard.funnelEmpty}</p>}
        </SectionCard>
      ) : null}

      <section aria-labelledby="modules-title">
        <h2 id="modules-title" className="text-lg font-semibold tracking-[-0.02em]">{dashboard.modulesTitle}</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 xl:grid-cols-3">
          {modules.filter((module) => module.key !== "jobs" || jobsEnabled).map((module) => {
            const Icon = module.icon;
            return (
              <Link
                key={module.key}
                href={`${home}${module.path}`}
                className="group flex items-center gap-3 rounded-2xl border border-border bg-card p-3 sm:items-start sm:p-4 text-card-foreground transition-colors hover:border-foreground/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted transition-colors duration-300 group-hover:bg-foreground group-hover:text-background">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{copy.navigation[module.key]}</span>
                  <span className="mt-0.5 hidden text-sm leading-5 text-muted-foreground sm:block">{dashboard.modules[module.key]}</span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
