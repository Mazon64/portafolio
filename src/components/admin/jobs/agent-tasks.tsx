"use client";

import { BotIcon, CheckCircle2Icon, CircleDashedIcon, LoaderCircleIcon, XCircleIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";

import { keepValues } from "@/components/admin/keep-form-values";
import { formatDate } from "@/components/admin/jobs/job-ui";
import { Badge, FormStatus, fieldClassName, type StatusTone } from "@/components/admin/ui";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  cancelAgentTaskAction,
  deleteAgentTaskAction,
  queueAgentTaskAction,
  retryAgentTaskAction,
  type AgentTaskActionState,
} from "@/app/(admin)/admin/[lang]/(protected)/jobs/tasks/actions";
import type { AgentEngineName, AgentRunnerData, AgentTaskData, AgentTaskKindName } from "@/data/agent-tasks";
import { jobsCopy } from "@/i18n/admin/jobs";
import type { Locale } from "@/i18n/config";

type AgentsCopy = (typeof jobsCopy)["es"]["jobs"]["agents"];

const statusTone: Record<AgentTaskData["status"], StatusTone> = { pending: "info", running: "warning", done: "success", failed: "error", cancelled: "info" };
const statusIcon = {
  pending: CircleDashedIcon,
  running: LoaderCircleIcon,
  done: CheckCircle2Icon,
  failed: XCircleIcon,
  cancelled: XCircleIcon,
} satisfies Record<AgentTaskData["status"], unknown>;

const isActive = (task: AgentTaskData) => task.status === "pending" || task.status === "running";

// Refreshes the server-rendered task data while an agent is working.
export function AgentTasksRefresher({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => router.refresh(), 8_000);
    return () => window.clearInterval(timer);
  }, [active, router]);
  return null;
}

export function RunnerStatus({ locale, runners, compact = false }: { locale: Locale; runners: AgentRunnerData[]; compact?: boolean }) {
  const copy = jobsCopy[locale].jobs.agents;
  const online = runners.find((runner) => runner.online);
  const setup = <Link href={`/admin/${locale}/settings#mcp`} className="underline underline-offset-4">{copy.setupLink}</Link>;
  if (online) {
    // Inline like the offline state, so the dot stays beside the text when it wraps.
    return (
      <p className="text-sm leading-6 text-muted-foreground">
        <span className="mr-2 inline-block size-2 rounded-full bg-emerald-500 align-middle" aria-hidden="true" />
        {copy.online(online.name, compact ? "" : new Intl.ListFormat(locale, { type: "conjunction" }).format(online.engines.map((engine) => copy.engines[engine])))}
      </p>
    );
  }
  return (
    <p className="text-sm leading-6 text-muted-foreground">
      <span className="mr-2 inline-block size-2 rounded-full bg-muted-foreground/40 align-middle" aria-hidden="true" />
      {runners.length ? copy.offline : copy.neverConnected} {setup}
    </p>
  );
}

export function AgentTaskLauncher({
  locale,
  kind,
  opportunityId,
  applicationId,
  tasks,
  runners,
}: {
  locale: Locale;
  kind: AgentTaskKindName;
  opportunityId?: string | null;
  applicationId?: string | null;
  tasks: AgentTaskData[];
  runners: AgentRunnerData[];
}) {
  const copy = jobsCopy[locale].jobs.agents;
  const [state, action, pending] = useActionState<AgentTaskActionState, FormData>(queueAgentTaskAction, { status: "idle" });
  const current = tasks.find((task) => task.kind === kind);
  const available = new Set<AgentEngineName>(runners.flatMap((runner) => runner.engines));
  const defaultEngine: AgentEngineName = available.size && !available.has("claude") ? "codex" : "claude";

  if (current && isActive(current)) {
    return (
      <div className="space-y-3">
        <AgentTasksRefresher active />
        <TaskSummary task={current} locale={locale} copy={copy} />
        <RunnerStatus locale={locale} runners={runners} compact />
        <Link href={`/admin/${locale}/jobs/tasks`} className={buttonVariants({ variant: "outline", size: "sm" })}>{copy.viewTasks}</Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm leading-6 text-muted-foreground">{kind === "evaluate_opportunity" ? copy.evaluateDescription : copy.prepareDescription}</p>
      {current ? (
        <div className="rounded-xl border border-border p-3">
          <p className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">{copy.lastResult}</p>
          <TaskSummary task={current} locale={locale} copy={copy} />
        </div>
      ) : null}
      <form action={action} {...keepValues(state.status)} className="space-y-3">
        <input type="hidden" name="lang" value={locale} />
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="opportunityId" value={opportunityId ?? ""} />
        <input type="hidden" name="applicationId" value={applicationId ?? ""} />
        <fieldset disabled={pending} className="space-y-3 disabled:opacity-60">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={copy.engine}>
            {(["claude", "codex"] as const).map((engine) => (
              <label key={engine} className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm has-checked:border-foreground has-checked:bg-muted">
                <input type="radio" name="engine" value={engine} defaultChecked={engine === defaultEngine} className="accent-foreground" />
                {copy.engines[engine]}
              </label>
            ))}
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">{copy.instructions}</summary>
            <textarea name="instructions" rows={3} maxLength={2000} placeholder={copy.instructionsPlaceholder} className={fieldClassName} />
          </details>
          <Button type="submit" size="sm">
            {pending ? <LoaderCircleIcon className="animate-spin" /> : <BotIcon />}
            {copy.submit}
          </Button>
        </fieldset>
      </form>
      <RunnerStatus locale={locale} runners={runners} compact />
      {state.status !== "idle" ? (
        <FormStatus tone={state.status === "queued" || state.status === "existing" ? "success" : "error"}>
          {copy.result[state.status]}{" "}
          {state.status === "queued" || state.status === "existing" ? <Link href={`/admin/${locale}/jobs/tasks`} className="underline underline-offset-4">{copy.viewTasks}</Link> : null}
        </FormStatus>
      ) : null}
    </div>
  );
}

function TaskSummary({ task, locale, copy }: { task: AgentTaskData; locale: Locale; copy: AgentsCopy }) {
  const Icon = statusIcon[task.status];
  const latest = task.progress.at(-1);
  return (
    <div className="space-y-2 text-sm leading-6">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={statusTone[task.status]}>
          <Icon className={task.status === "running" ? "size-3 animate-spin" : "size-3"} aria-hidden="true" />
          {copy.statuses[task.status]}
        </Badge>
        <span className="text-xs text-muted-foreground">{copy.engines[task.engine]} · {formatDate(task.finishedAt ?? task.createdAt, locale, true)}</span>
      </div>
      {task.status === "pending" ? <p className="text-muted-foreground">{copy.waiting}</p> : null}
      {task.status === "running" && latest ? <p className="text-muted-foreground">{latest.text}</p> : null}
      {task.summary ? <p className="whitespace-pre-line">{task.summary}</p> : null}
      {task.status === "failed" ? <p className="text-destructive">{task.error === "interrupted" ? copy.interrupted : task.error}</p> : null}
    </div>
  );
}

function TaskButton({ action, task, locale, label, variant = "ghost" }: { action: typeof cancelAgentTaskAction; task: AgentTaskData; locale: Locale; label: string; variant?: "ghost" | "outline" }) {
  const [state, formAction, pending] = useActionState<AgentTaskActionState, FormData>(action, { status: "idle" });
  const copy = jobsCopy[locale].jobs.agents;
  return (
    <form action={formAction} className="inline-flex items-center gap-2">
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="id" value={task.id} />
      <input type="hidden" name="opportunityId" value={task.opportunityId ?? ""} />
      <input type="hidden" name="applicationId" value={task.applicationId ?? ""} />
      <Button type="submit" size="sm" variant={variant} disabled={pending}>{label}</Button>
      {state.status !== "idle" && state.status !== "done" ? <span role="alert" className="text-xs text-destructive">{copy.result[state.status]}</span> : null}
    </form>
  );
}

export function AgentTaskList({ locale, tasks }: { locale: Locale; tasks: AgentTaskData[] }) {
  const copy = jobsCopy[locale].jobs.agents;
  return (
    <ul className="space-y-4">
      <AgentTasksRefresher active={tasks.some(isActive)} />
      {tasks.map((task) => {
        const href = task.applicationId ? `/admin/${locale}/jobs/applications/${task.applicationId}` : task.opportunityId ? `/admin/${locale}/jobs/opportunities/${task.opportunityId}` : null;
        return (
          <li key={task.id} className="rounded-2xl border border-border p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-xs tracking-wide text-muted-foreground uppercase">{copy.kinds[task.kind]}</p>
                <p className="mt-1 truncate font-semibold">{[task.title, task.company].filter(Boolean).join(" · ") || "—"}</p>
              </div>
              {href ? <Link href={href} className={buttonVariants({ variant: "outline", size: "sm" })}>{copy.openTarget}</Link> : null}
            </div>
            <div className="mt-3"><TaskSummary task={task} locale={locale} copy={copy} /></div>
            {task.instructions ? <p className="mt-2 text-xs text-muted-foreground">“{task.instructions}”</p> : null}
            {task.progress.length ? (
              <details className="mt-3 text-sm" open={task.status === "running"}>
                <summary className="cursor-pointer text-muted-foreground">{copy.started} {formatDate(task.claimedAt, locale, true)}</summary>
                <ol className="mt-2 space-y-1 border-l border-border pl-4">
                  {task.progress.map((step, index) => (
                    <li key={index} className="text-muted-foreground"><span className="font-mono text-xs">{new Intl.DateTimeFormat(locale, { timeStyle: "short" }).format(new Date(step.at))}</span> {step.text}</li>
                  ))}
                </ol>
              </details>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              {isActive(task) ? <TaskButton action={cancelAgentTaskAction} task={task} locale={locale} label={copy.cancel} /> : null}
              {task.status === "failed" || task.status === "cancelled" ? <TaskButton action={retryAgentTaskAction} task={task} locale={locale} label={copy.retry} variant="outline" /> : null}
              {!isActive(task) || task.status === "pending" ? <TaskButton action={deleteAgentTaskAction} task={task} locale={locale} label={copy.delete} /> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
