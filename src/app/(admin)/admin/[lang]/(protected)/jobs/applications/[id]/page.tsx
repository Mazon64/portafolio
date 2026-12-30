import {
  ArrowRightLeftIcon,
  ArrowUpRightIcon,
  BellRingIcon,
  EyeIcon,
  FileTextIcon,
  FlagIcon,
  MailCheckIcon,
  MailIcon,
  MessageSquareTextIcon,
  SendIcon,
  StickyNoteIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { DeleteForm } from "@/components/admin/delete-form";
import {
  GenerateDocumentsPanel,
  NoteForm,
  OverviewForm,
  SendPanel,
  ShareLinkCreator,
  TextDocumentPanel,
  type SendContext,
} from "@/components/admin/jobs/application-panels";
import { AgentTaskLauncher } from "@/components/admin/jobs/agent-tasks";
import { formatDate, Meta, requestTime, ScoreBadge } from "@/components/admin/jobs/job-ui";
import { SectionNav } from "@/components/admin/section-nav";
import { SubmitButton } from "@/components/admin/submit-button";
import { BackLink, Badge, SectionCard } from "@/components/admin/ui";
import { buttonVariants } from "@/components/ui/button";
import { applicationMessages, getApplication, readJobSearchProfile, type ApplicationDetail, type ApplicationEventData } from "@/data/jobs";
import { agentTasksFor, listAgentRunners } from "@/data/agent-tasks";
import { getCvContent } from "@/data/portfolio";
import { getSiteIdentity } from "@/data/site";
import { adminCopy, type AdminCopy } from "@/i18n/admin";
import { hasLocale, type Locale } from "@/i18n/config";
import { applicationStatuses, type ApplicationStatusName } from "@/lib/jobs/schemas";
import { applicationSender, isDocumentGenerationEnabled } from "@/lib/platform/features";
import { applyProposedStatusAction, deleteApplicationAction, revokeShareLinkAction } from "../../actions";

export default async function ApplicationPage({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  if (!hasLocale(lang) || !z.uuid().safeParse(id).success) notFound();
  const application = await getApplication(id);
  if (!application) notFound();
  const all = adminCopy[lang];
  const copy = all.jobs;
  const d = copy.detail;
  const [profile, messages, portfolio, identity, tasks, runners] = await Promise.all([
    readJobSearchProfile(),
    applicationMessages(application.id),
    getCvContent(application.locale),
    getSiteIdentity(application.locale),
    agentTasksFor({ applicationId: application.id, opportunityId: application.opportunity?.id }).catch(() => []),
    listAgentRunners(),
  ]);
  const sender = await applicationSender();
  const generationEnabled = await isDocumentGenerationEnabled();
  const artifacts = application.artifacts.map((artifact) => ({ id: artifact.id, title: artifact.title, kind: artifact.kind, archived: artifact.status === "archived" }));
  const sendContext: SendContext = {
    applicationId: application.id,
    updatedAt: application.updatedAt,
    requestKey: crypto.randomUUID(),
    company: application.company,
    role: application.role,
    sourceUrl: application.sourceUrl,
    contactEmail: application.contactEmail,
    contactName: application.contactName,
    defaultChannel: application.channel,
    artifacts,
    messages,
    sender: { configured: Boolean(sender), from: sender?.from ?? null, replyTo: portfolio.profile.email, name: portfolio.profile.fullName },
    signature: { email: portfolio.profile.email, portfolio: identity.domain ?? identity.siteUrl, social: portfolio.profile.socialLinks.map((link) => `${link.label}: ${link.url}`) },
    sharing: profile.sharing,
  };
  const now = requestTime();

  return (
    <div className="space-y-6">
      <BackLink href={`/admin/${lang}/jobs/applications`}>{copy.applications.back}</BackLink>
      <header className="flex flex-wrap items-start justify-between gap-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={application.status === "rejected" || application.status === "withdrawn" ? "info" : application.status === "preparing" ? "warning" : "success"}>{copy.applicationStatuses[application.status]}</Badge>
            {application.score !== null ? <ScoreBadge score={application.score} label="" /> : null}
          </div>
          <h2 className="mt-3 text-2xl font-semibold tracking-[-0.03em] text-balance sm:text-3xl">{application.role}</h2>
          <p className="mt-1 text-lg font-medium">{application.company}</p>
          <div className="mt-2">
            <Meta items={[application.channel && copy.channels[application.channel], application.portal && copy.portals[application.portal], application.appliedAt && `${copy.applications.appliedOn} ${formatDate(application.appliedAt, lang)}`, application.nextFollowUpAt && `${copy.applications.followUpOn} ${formatDate(application.nextFollowUpAt, lang)}`]} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {application.sourceUrl ? <a href={application.sourceUrl} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline" })}>{d.openPosting}<ArrowUpRightIcon aria-hidden="true" /></a> : null}
          <Link href={`/admin/${lang}/jobs/assistant?application=${application.id}`} className={buttonVariants({ variant: "outline" })}><MessageSquareTextIcon />{d.assistant}</Link>
        </div>
      </header>

      <SectionNav
        label={application.role}
        items={[
          { id: "documents", label: d.documentsTitle },
          { id: "send", label: d.sendTitle },
          { id: "timeline", label: d.timelineTitle },
        ]}
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-6">
          <SectionCard id="documents" title={d.documentsTitle} description={d.documentsDescription}>
            {application.artifacts.length ? (
              <ul className="divide-y divide-border">
                {application.artifacts.map((artifact) => (
                  <li key={artifact.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{artifact.title}</p>
                      <p className="font-mono text-xs text-muted-foreground">{all.documents.kinds[artifact.kind]} · {formatDate(artifact.createdAt, lang)}</p>
                    </div>
                    <Link href={`/admin/${lang}/documents/${artifact.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}><EyeIcon />{d.review}</Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted-foreground">{d.noDocuments}</p>}
            <div className="mt-6 space-y-8 border-t border-border pt-6">
              <div>
                <h3 className="font-semibold">{d.generateTitle}</h3>
                <p className="mt-1 mb-4 text-sm leading-6 text-muted-foreground">{d.generateDescription}</p>
                <GenerateDocumentsPanel locale={lang} documentsCopy={all.documents} applicationId={application.id} defaultLocale={application.locale} enabled={generationEnabled} />
              </div>
              <div>
                <h3 className="font-semibold">{d.textTitle}</h3>
                <p className="mt-1 mb-4 text-sm leading-6 text-muted-foreground">{d.textDescription}</p>
                <TextDocumentPanel locale={lang} applicationId={application.id} defaultLocale={application.locale} enabled={generationEnabled} />
              </div>
            </div>
          </SectionCard>

          <SectionCard id="send" title={d.sendTitle} description={d.sendDescription}>
            <SendPanel locale={lang} context={sendContext} />
          </SectionCard>

          <SectionCard id="timeline" title={d.timelineTitle}>
            <NoteForm locale={lang} applicationId={application.id} />
            <ol className="mt-6">
              {application.events.map((event) => <TimelineItem key={event.id} event={event} application={application} locale={lang} copy={copy} />)}
            </ol>
          </SectionCard>
        </div>

        <aside className="space-y-6">
          <SectionCard title={d.overview}>
            <OverviewForm key={application.updatedAt} locale={lang} application={application} />
          </SectionCard>

          <SectionCard title={copy.agents.title} description={copy.agents.description}>
            <AgentTaskLauncher locale={lang} kind="prepare_application" applicationId={application.id} opportunityId={application.opportunity?.id} tasks={tasks} runners={runners} />
          </SectionCard>

          <SectionCard title={d.sharedTitle}>
            {application.sharedSnapshot ? <SharedSnapshot snapshot={application.sharedSnapshot} copy={copy} locale={lang} /> : <p className="text-sm text-muted-foreground">{d.sharedEmpty}</p>}
          </SectionCard>

          <SectionCard title={d.linksTitle} description={d.linksDescription}>
            {application.shareLinks.length ? (
              <ul className="mb-5 space-y-3">
                {application.shareLinks.map((link) => {
                  const expired = new Date(link.expiresAt).getTime() <= now;
                  return (
                    <li key={link.id} className="rounded-xl border border-border p-3 text-sm">
                      <p className="truncate font-medium">{link.artifactTitle}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {d.views(link.viewCount)}
                        {link.lastViewedAt ? ` · ${d.lastView} ${formatDate(link.lastViewedAt, lang, true)}` : ""}
                        {" · "}
                        {link.revokedAt ? d.revoked : link.archived ? d.archivedLink : expired ? d.expired : `${d.expires} ${formatDate(link.expiresAt, lang)}`}
                      </p>
                      {!link.revokedAt && !expired ? (
                        <form action={revokeShareLinkAction} className="mt-2">
                          <input type="hidden" name="lang" value={lang} />
                          <input type="hidden" name="id" value={link.id} />
                          <input type="hidden" name="applicationId" value={application.id} />
                          <SubmitButton size="sm" variant="ghost">{d.revoke}</SubmitButton>
                        </form>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : <p className="mb-5 text-sm text-muted-foreground">{d.noLinks}</p>}
            <ShareLinkCreator locale={lang} applicationId={application.id} artifacts={artifacts.filter((artifact) => !artifact.archived)} defaultDays={profile.sharing.linkExpiryDays} />
          </SectionCard>

          {application.opportunity?.requirements.length ? (
            <SectionCard title={d.requirementsTitle}>
              <ul className="space-y-2 text-sm leading-6">
                {application.opportunity.requirements.map((requirement, index) => (
                  <li key={index} className="flex gap-2"><Badge>{copy.requirementKinds[requirement.kind]}</Badge><span>{requirement.text}</span></li>
                ))}
              </ul>
            </SectionCard>
          ) : null}

          <SectionCard title={d.descriptionTitle}>
            <details>
              <summary className="cursor-pointer text-sm text-muted-foreground">{application.jobDescription.slice(0, 160)}…</summary>
              <div className="mt-3 max-h-[32rem] overflow-y-auto text-sm leading-6 whitespace-pre-line">{application.jobDescription}</div>
            </details>
            {application.opportunity ? <Link href={`/admin/${lang}/jobs/opportunities/${application.opportunity.id}`} className="mt-3 inline-block text-sm underline underline-offset-4">{copy.opportunities.open}</Link> : null}
          </SectionCard>

          <DeleteForm
            action={deleteApplicationAction}
            id={application.id}
            label={d.delete}
            confirmText={d.deleteConfirm}
            messages={d.deleteMessages}
            fields={{ lang }}
          />
        </aside>
      </div>
    </div>
  );
}

const eventIcon: Partial<Record<string, LucideIcon>> = {
  status_changed: ArrowRightLeftIcon,
  document_added: FileTextIcon,
  email_sent: SendIcon,
  marked_sent: SendIcon,
  cv_viewed: EyeIcon,
  email_received: MailIcon,
  email_delivery: MailCheckIcon,
  note: StickyNoteIcon,
  follow_up: BellRingIcon,
};

function TimelineItem({ event, application, locale, copy }: { event: ApplicationEventData; application: ApplicationDetail; locale: Locale; copy: AdminCopy["jobs"] }) {
  const d = copy.detail;
  const data = event.data ?? {};
  const statusName = (value: unknown) => (typeof value === "string" && (applicationStatuses as readonly string[]).includes(value) ? copy.applicationStatuses[value as ApplicationStatusName] : null);
  const proposed = typeof data.proposedStatus === "string" && (applicationStatuses as readonly string[]).includes(data.proposedStatus) ? (data.proposedStatus as ApplicationStatusName) : null;
  const Icon = eventIcon[event.kind] ?? FlagIcon;
  let detail: string | null = null;
  if (event.kind === "status_changed") detail = [statusName(data.from), statusName(data.to)].filter(Boolean).join(" → ");
  else if (event.kind === "note" || event.kind === "follow_up") detail = typeof data.text === "string" ? data.text : null;
  else if (event.kind === "document_added" && Array.isArray(data.documents)) detail = data.documents.join(", ");
  else if (event.kind === "email_sent") detail = [data.to, data.subject].filter((value) => typeof value === "string").join(" · ");
  else if (event.kind === "marked_sent") detail = typeof data.destination === "string" ? data.destination : null;
  else if (event.kind === "cv_viewed") detail = typeof data.document === "string" ? data.document : null;
  else if (event.kind === "email_received") detail = [data.from, data.subject].filter((value) => typeof value === "string").join(" · ");
  else if (event.kind === "email_delivery") detail = [typeof data.status === "string" ? d.deliveryStatuses[data.status] ?? data.status : null, data.to, data.reason].filter((value) => typeof value === "string" && value).join(" · ");
  return (
    <li className="group/event relative pb-5 pl-11 last:pb-0">
      <span className="absolute top-8 bottom-0 left-4 w-px bg-border group-last/event:hidden" aria-hidden="true" />
      <span className="absolute top-0 left-0 grid size-8 place-items-center rounded-full border border-border bg-muted" aria-hidden="true"><Icon className="size-3.5" /></span>
      <p className="text-sm font-medium">{d.events[event.kind as keyof typeof d.events] ?? event.kind}</p>
      <p className="text-xs text-muted-foreground">{formatDate(event.occurredAt, locale, true)} · {d.sources[event.source]}</p>
      {detail ? <p className="mt-1 text-sm leading-6 whitespace-pre-line text-foreground/90">{detail}</p> : null}
      {proposed && proposed !== application.status ? (
        <form action={applyProposedStatusAction} className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <input type="hidden" name="lang" value={locale} />
          <input type="hidden" name="id" value={application.id} />
          <input type="hidden" name="updatedAt" value={application.updatedAt} />
          <input type="hidden" name="status" value={proposed} />
          <span className="text-muted-foreground">{d.proposedStatus(copy.applicationStatuses[proposed])}</span>
          <SubmitButton size="sm" variant="outline">{d.applyProposal}</SubmitButton>
        </form>
      ) : null}
    </li>
  );
}

function SharedSnapshot({ snapshot, copy, locale }: { snapshot: Record<string, unknown>; copy: AdminCopy["jobs"]; locale: Locale }) {
  const channel = typeof snapshot.channel === "string" && snapshot.channel in copy.channels ? copy.channels[snapshot.channel as keyof typeof copy.channels] : null;
  const documents = Array.isArray(snapshot.documents) ? (snapshot.documents as Array<{ title?: string }>).map((document) => document.title).filter(Boolean) : [];
  const text = typeof snapshot.body === "string" ? snapshot.body : typeof snapshot.message === "string" ? snapshot.message : null;
  return (
    <div className="space-y-2 text-sm">
      <Meta items={[channel, typeof snapshot.sentAt === "string" && formatDate(snapshot.sentAt, locale, true)]} />
      {typeof snapshot.to === "string" ? <p><span className="text-muted-foreground">{copy.detail.to}:</span> {snapshot.to}</p> : null}
      {typeof snapshot.destination === "string" ? <p className="break-words"><span className="text-muted-foreground">{copy.detail.destination}:</span> {snapshot.destination}</p> : null}
      {typeof snapshot.subject === "string" ? <p className="font-medium">{snapshot.subject}</p> : null}
      {documents.length ? <ul className="list-disc pl-5">{documents.map((title) => <li key={title}>{title}</li>)}</ul> : null}
      {text ? (
        <details>
          <summary className="cursor-pointer text-muted-foreground">{copy.detail.body}</summary>
          <p className="mt-2 whitespace-pre-line">{text}</p>
        </details>
      ) : null}
    </div>
  );
}
