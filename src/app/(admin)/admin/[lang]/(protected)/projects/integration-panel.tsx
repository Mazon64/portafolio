"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleCheckIcon, CircleDashedIcon } from "lucide-react";
import { HelpTip } from "@/components/admin/help-tip";
import { keepValues } from "@/components/admin/keep-form-values";
import { fieldClassName, FormStatus, type StatusTone } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import type { ProjectIntegrationWorkspace, RepositoryCandidates } from "@/data/admin/project-integration";
import type { ProjectIntegrationCopy } from "@/i18n/project-integration";
import type { Locale } from "@/i18n/config";
import { milestoneProgress } from "@/lib/projects/schemas";
import { projectIntegrationAction, type ProjectIntegrationState } from "./integration-actions";

const initial: ProjectIntegrationState = { status: "idle" };
const field = fieldClassName;
const panel = "rounded-2xl border border-border bg-card p-6";
async function configurationAction(previous: ProjectIntegrationState, data: FormData) {
  return { ...previous, ...await projectIntegrationAction(previous, data) };
}
const feedbackTone: Partial<Record<ProjectIntegrationState["status"], StatusTone>> = { success: "success", queued: "info", "cache-error": "warning" };

// Failures interrupt; a repository the App cannot reach offers the installation link.
function Feedback({ state, copy, installUrl }: { state: ProjectIntegrationState; copy: ProjectIntegrationCopy; installUrl?: string | null }) {
  if (state.status === "idle") return null;
  return <FormStatus tone={feedbackTone[state.status] ?? "error"} className="mt-4">
    {copy.statuses[state.status]}
    {state.status === "not-found" && installUrl ? <> <a href={installUrl} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-4">{copy.installApp}</a></> : null}
  </FormStatus>;
}

export function PortfolioPilot({ locale, copy, enabled, installUrl }: { locale: Locale; copy: ProjectIntegrationCopy; enabled: boolean; installUrl: string | null }) {
  const [state, action, pending] = useActionState(projectIntegrationAction, initial);
  const router = useRouter();
  useEffect(() => { if (state.projectId) router.push(`/admin/${locale}/projects/${state.projectId}`); }, [state.projectId, router, locale]);
  return <form action={action} {...keepValues(state.status)} className={`${panel} my-6`}>
    <input type="hidden" name="operation" value="connect" />
    <div className="flex items-center gap-1">
      <h2 className="text-lg font-semibold tracking-[-0.02em]">{copy.connectTitle}</h2>
      <HelpTip topic={copy.connectTitle}>{copy.connectHelp}</HelpTip>
    </div>
    <p className="mt-1.5 mb-5 text-sm leading-6 text-muted-foreground">{copy.automaticHint}</p>
    <label className="block text-sm font-medium">{copy.repository}<input name="repositoryFullName" className={field} placeholder="owner/repository" required disabled={!enabled || pending} /></label>
    <PublishPrivate copy={copy} disabled={!enabled || pending} />
    <Button type="submit" variant="outline" className="mt-4" disabled={!enabled || pending}>{pending ? copy.working : copy.connect}</Button>
    <Feedback state={state} copy={copy} installUrl={installUrl} />
  </form>;
}

function PublishPrivate({ copy, disabled }: { copy: ProjectIntegrationCopy; disabled: boolean }) {
  return <div className="mt-4 flex items-center gap-1">
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="publishPrivate" disabled={disabled} />{copy.publishPrivate}</label>
    <HelpTip topic={copy.publishPrivate}>{copy.publishPrivateHint}</HelpTip>
  </div>;
}

export function RepositoryCandidateList({ locale, copy, enabled, data, installUrl }: { locale: Locale; copy: ProjectIntegrationCopy; enabled: boolean; data: RepositoryCandidates; installUrl: string | null }) {
  return <section className={`${panel} my-6 space-y-4`}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-1"><h2 className="text-lg font-semibold tracking-[-0.02em]">{copy.candidatesTitle}</h2><HelpTip topic={copy.candidatesTitle}>{copy.candidatesHint}</HelpTip></div>
      {installUrl && <a href={installUrl} target="_blank" rel="noreferrer" className="text-sm underline underline-offset-4">{copy.installApp}</a>}
    </div>
    {data.warnings.length > 0 && <p className="text-sm text-muted-foreground">{copy.candidatesWarning}</p>}
    {!data.candidates.length && <p className="text-sm text-muted-foreground">{copy.candidatesEmpty}</p>}
    <ul className="divide-y divide-border">{data.candidates.map((candidate) => <li key={candidate.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
      <div><p className="font-medium">{candidate.fullName}</p><p className="text-xs text-muted-foreground">{candidate.private ? copy.visibility.private : copy.visibility.public} · {candidate.origins.map((origin) => copy.origins[origin]).join(" · ")}</p></div>
      {candidate.projectId ? <a href={`/admin/${locale}/projects/${candidate.projectId}`} className="underline underline-offset-4">{copy.linkedProject}</a>
        : candidate.private && !candidate.installed ? <span className="text-xs text-muted-foreground">{copy.needsInstall}</span>
        : <CandidateConnect id={candidate.id} isPrivate={candidate.private} locale={locale} copy={copy} enabled={enabled} installUrl={installUrl} />}
    </li>)}</ul>
  </section>;
}

function CandidateConnect({ id, isPrivate, locale, copy, enabled, installUrl }: { id: string; isPrivate: boolean; locale: Locale; copy: ProjectIntegrationCopy; enabled: boolean; installUrl: string | null }) {
  const [state, action, pending] = useActionState(projectIntegrationAction, initial);
  const router = useRouter();
  useEffect(() => { if (state.projectId) router.push(`/admin/${locale}/projects/${state.projectId}`); }, [state.projectId, router, locale]);
  return <form action={action} className="flex flex-wrap items-center gap-3">
    <input type="hidden" name="operation" value="connect" /><input type="hidden" name="repositoryId" value={id} />
    {isPrivate && <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="publishPrivate" disabled={!enabled || pending} />{copy.publishPrivate}</label>}
    <Button type="submit" variant="outline" size="sm" disabled={!enabled || pending}>{pending ? copy.working : copy.connect}</Button>
    <Feedback state={state} copy={copy} installUrl={installUrl} />
  </form>;
}

export function ProjectIntegrationPanel({ workspace, copy, enabled }: { workspace: ProjectIntegrationWorkspace; copy: ProjectIntegrationCopy; enabled: boolean }) {
  const router = useRouter();
  const published = workspace.published;
  return <div className="mt-8 space-y-6">
    {!enabled && <p className="text-sm text-muted-foreground">{copy.disabled}</p>}
    <Configuration key={workspace.project.id} workspace={workspace} copy={copy} enabled={enabled} />
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-4"><h2 className="text-lg font-semibold tracking-[-0.02em]">{copy.jobs}</h2><Button variant="ghost" onClick={() => router.refresh()}>{copy.refresh}</Button></div>
      <div className="mt-4 flex flex-wrap gap-3">
        <Operation projectId={workspace.project.id} operation="sync" label={copy.sync} copy={copy} enabled={enabled && Boolean(workspace.integration?.enabled)} />
        <Operation projectId={workspace.project.id} operation="process" label={copy.process} copy={copy} enabled={enabled && Boolean(workspace.integration?.enabled)} />
      </div>
      <ul className="mt-5 divide-y divide-border">{workspace.jobs.map((job) => <li key={job.id} className="py-4 text-sm">
        <p>{copy.jobStatuses[job.status as keyof typeof copy.jobStatuses] ?? job.status} · {copy.attempts}: {job.attempts}</p>
        <p className="mt-1 font-mono text-xs text-muted-foreground">{job.createdAt}{job.requestedSha && ` · ${job.requestedSha.slice(0, 10)}`}</p>
        {job.error && <p className="mt-1 text-muted-foreground">{job.error} · {copy.nextAttempt}: {job.availableAt}</p>}
        {job.status === "FAILED" && <Operation projectId={workspace.project.id} operation="retry" jobId={job.id} label={copy.retry} copy={copy} enabled={enabled} />}
      </li>)}</ul>
      {!workspace.jobs.length && <p className="mt-5 text-muted-foreground">{copy.noJobs}</p>}
    </section>
    <section className={panel}>
      <h2 className="text-lg font-semibold tracking-[-0.02em]">{copy.published}</h2>
      {published ? <>
        <p className="mt-3 font-mono text-xs text-muted-foreground">{published.commitSha.slice(0, 10)} · {published.publishedAt}</p>
        <ul className="mt-4 flex flex-wrap gap-3 text-sm">{published.sources.map((source) => <li key={source.path}><a href={source.sourceUrl} target="_blank" rel="noreferrer" className="underline underline-offset-4">{source.path}</a></li>)}</ul>
        {published.snapshot && <div className="mt-6 space-y-4 text-sm">
          <p>{published.snapshot.metadata.techStack.join(" · ")}</p>
          <p className="flex items-center gap-1">{copy.progress}: {milestoneProgress(published.snapshot.milestones) === null ? copy.progressUnknown : `${milestoneProgress(published.snapshot.milestones)}%`}<HelpTip topic={copy.progress}>{copy.milestoneHint}</HelpTip></p>
          <p className="flex items-center gap-1">{copy.assets}: {published.snapshot.assets.length}<HelpTip topic={copy.assets}>{copy.mediaRoot}</HelpTip></p>
          <ul className="space-y-4">{published.snapshot.milestones.map((m) => <li key={m.id} className="flex items-start gap-2">{m.completed ? <CircleCheckIcon className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label={copy.milestoneDone} /> : <CircleDashedIcon className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-label={m.assessment?.status === "unverified" ? copy.milestoneUnverified : copy.milestonePending} />}<div><p>{m.title.es} / {m.title.en}</p><p className="mt-1 text-xs">{m.completed ? copy.milestoneDone : m.assessment?.status === "unverified" ? copy.milestoneUnverified : copy.milestonePending}</p>{m.assessment && <><p className="mt-2 text-muted-foreground">{m.assessment.reason.es} / {m.assessment.reason.en}</p><ul className="mt-2 space-y-2">{m.assessment.citations.map((citation, index) => <li key={`${citation.sourceHash}-${index}`}><a href={citation.url} target="_blank" rel="noreferrer" className="underline underline-offset-4">{citation.path}</a><blockquote className="mt-1 border-l border-border pl-3 text-xs text-muted-foreground">{citation.quote}</blockquote></li>)}</ul></>}{!m.assessment && m.evidence && <a href={m.evidence} target="_blank" rel="noreferrer" className="underline underline-offset-4">{copy.evidence}</a>}</div></li>)}</ul>
        </div>}
      </> : <p className="mt-3 text-sm text-muted-foreground">{copy.waitingAutomatic}</p>}
    </section>
  </div>;
}

function Configuration({ workspace, copy, enabled }: { workspace: ProjectIntegrationWorkspace; copy: ProjectIntegrationCopy; enabled: boolean }) {
  const [state, action, pending] = useActionState(configurationAction, initial);
  const [initialToken] = useState(workspace.integration?.updatedAt ?? "");
  return <form action={action} {...keepValues(state.status)} className={panel}>
    <input type="hidden" name="operation" value="save" /><input type="hidden" name="projectId" value={workspace.project.id} />
    <input type="hidden" name="updatedAt" value={state.configurationUpdatedAt ?? initialToken} />
    <fieldset disabled={!enabled || pending} className="space-y-5 disabled:opacity-60">
      <label className="block text-sm font-medium">{copy.repository}<input name="repositoryFullName" className={field} defaultValue={workspace.project.repositoryFullName} required /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="enabled" defaultChecked={workspace.integration?.enabled ?? false} />{copy.enabled}</label>
      <Button type="submit">{pending ? copy.saving : copy.save}</Button>
    </fieldset>
    <Feedback state={state} copy={copy} />
  </form>;
}

function Operation({ projectId, operation, label, copy, enabled, jobId }: { projectId: string; operation: string; label: string; copy: ProjectIntegrationCopy; enabled: boolean; jobId?: string }) {
  const [state, action, pending] = useActionState(projectIntegrationAction, initial);
  return <form action={action} className="my-2">
    <input type="hidden" name="operation" value={operation} /><input type="hidden" name="projectId" value={projectId} />
    {jobId && <input type="hidden" name="jobId" value={jobId} />}
    <Button type="submit" variant="outline" disabled={!enabled || pending}>{pending ? copy.working : label}</Button>
    <Feedback state={state} copy={copy} />
  </form>;
}
