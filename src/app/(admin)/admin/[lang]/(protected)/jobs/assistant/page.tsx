import { CheckIcon, MessageSquarePlusIcon, SparklesIcon } from "lucide-react";
import Link from "next/link";
import { z } from "zod";

import { AssistantComposer } from "@/components/admin/jobs/assistant-composer";
import { formatDate } from "@/components/admin/jobs/job-ui";
import { Badge, EmptyState, SectionCard } from "@/components/admin/ui";
import { SubmitButton } from "@/components/admin/submit-button";
import { buttonVariants } from "@/components/ui/button";
import { getAssistantThread, listAssistantThreads, type AssistantMessageData } from "@/data/assistant";
import { getApplication, getOpportunity } from "@/data/jobs";
import { adminCopy, type AdminCopy } from "@/i18n/admin";
import { hasLocale, type Locale } from "@/i18n/config";
import { messagePlainText } from "@/lib/documents/schemas";
import type { StoredProposal } from "@/lib/jobs/assistant";
import { cn } from "@/lib/utils";
import { applyProposalAction, deleteThreadAction } from "./actions";

const uuid = z.uuid().optional().catch(undefined);

export default async function AssistantPage({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ lang }, query] = await Promise.all([params, searchParams]);
  if (!hasLocale(lang)) return null;
  const copy = adminCopy[lang].jobs;
  const a = copy.assistant;
  const threadId = uuid.parse(query.thread);
  const [threads, thread] = await Promise.all([listAssistantThreads(), threadId ? getAssistantThread(threadId) : null]);
  // A new conversation can start linked to an application or an opportunity.
  const linkApplication = !thread ? uuid.parse(query.application) : undefined;
  const linkOpportunity = !thread && !linkApplication ? uuid.parse(query.opportunity) : undefined;
  const [pendingApplication, pendingOpportunity] = await Promise.all([
    linkApplication ? getApplication(linkApplication) : null,
    linkOpportunity ? getOpportunity(linkOpportunity) : null,
  ]);
  // Opening the assistant from an application resumes its latest conversation.
  const resumed = !thread && (linkApplication || linkOpportunity) ? threads.find((item) => (linkApplication ? item.applicationId === linkApplication : item.opportunityId === linkOpportunity)) : undefined;
  const active = thread ?? (resumed ? await getAssistantThread(resumed.id) : null);
  const application = active?.application ?? (pendingApplication && { id: pendingApplication.id, company: pendingApplication.company, role: pendingApplication.role });
  const opportunity = active?.opportunity ?? (pendingOpportunity && { id: pendingOpportunity.id, company: pendingOpportunity.company, title: pendingOpportunity.title });

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <nav aria-label={a.threads} className="space-y-3">
        <Link href={`/admin/${lang}/jobs/assistant`} className={cn(buttonVariants({ variant: "outline" }), "w-full justify-start")}>
          <MessageSquarePlusIcon />
          {a.newThread}
        </Link>
        {threads.length ? (
          <ul className="space-y-1">
            {threads.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/admin/${lang}/jobs/assistant?thread=${item.id}`}
                  aria-current={active?.id === item.id ? "page" : undefined}
                  className={cn("block rounded-lg px-3 py-2 text-sm hover:bg-muted", active?.id === item.id && "bg-muted font-medium")}
                >
                  <span className="block truncate">{item.title}</span>
                  <span className="text-xs text-muted-foreground">{formatDate(item.updatedAt, lang)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="px-3 text-sm text-muted-foreground">{a.noThreads}</p>}
      </nav>

      <div className="min-w-0 space-y-4">
        <SectionCard
          title={active?.title ?? a.title}
          description={a.description}
          actions={active ? (
            <form action={deleteThreadAction}>
              <input type="hidden" name="lang" value={lang} />
              <input type="hidden" name="id" value={active.id} />
              <SubmitButton size="sm" variant="ghost">{a.deleteThread}</SubmitButton>
            </form>
          ) : null}
        >
          {application || opportunity ? (
            <div className="mb-5 flex flex-wrap gap-2 text-sm">
              {application ? <Link href={`/admin/${lang}/jobs/applications/${application.id}`} className="rounded-full border border-border px-3 py-1 hover:bg-muted">{a.linkedApplication}: {application.role} · {application.company}</Link> : null}
              {opportunity ? <Link href={`/admin/${lang}/jobs/opportunities/${opportunity.id}`} className="rounded-full border border-border px-3 py-1 hover:bg-muted">{a.linkedOpportunity}: {opportunity.title} · {opportunity.company}</Link> : null}
            </div>
          ) : null}
          {active?.messages.length ? (
            <ol className="space-y-5">
              {active.messages.map((message) => (
                <MessageItem key={message.id} message={message} locale={lang} copy={copy} hasApplication={Boolean(application)} hasOpportunity={Boolean(opportunity)} />
              ))}
            </ol>
          ) : (
            <EmptyState icon={<SparklesIcon />} title={a.emptyTitle} description={a.emptyDescription} />
          )}
        </SectionCard>
        <AssistantComposer locale={lang} threadId={active?.id ?? null} applicationId={active ? null : application?.id ?? null} opportunityId={active ? null : opportunity?.id ?? null} />
      </div>
    </div>
  );
}

function MessageItem({ message, locale, copy, hasApplication, hasOpportunity }: { message: AssistantMessageData; locale: Locale; copy: AdminCopy["jobs"]; hasApplication: boolean; hasOpportunity: boolean }) {
  const a = copy.assistant;
  const mine = message.role === "user";
  return (
    <li className={cn("flex flex-col gap-2", mine ? "items-end" : "items-start")}>
      <p className="font-mono text-[0.68rem] tracking-[0.08em] text-muted-foreground uppercase">{mine ? a.you : a.assistantName}</p>
      <div className={cn("max-w-[42rem] rounded-2xl px-4 py-3 text-sm leading-6 whitespace-pre-line", mine ? "bg-foreground text-background" : "bg-muted")}>{message.content}</div>
      {message.attachmentIds.length ? (
        <div className="flex flex-wrap justify-end gap-2">
          {message.attachmentIds.map((id) => (
            <a key={id} href={`/api/admin/jobs/attachments/${id}`} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/admin/jobs/attachments/${id}`} alt="" className="h-28 w-auto rounded-lg border border-border object-cover" />
            </a>
          ))}
        </div>
      ) : null}
      {message.proposals.length ? (
        <div className="grid w-full max-w-[42rem] gap-3">
          {message.proposals.map((proposal) => (
            <ProposalCard key={proposal.id} proposal={proposal} messageId={message.id} locale={locale} copy={copy} hasApplication={hasApplication} hasOpportunity={hasOpportunity} />
          ))}
        </div>
      ) : null}
    </li>
  );
}

function ProposalCard({ proposal, messageId, locale, copy, hasApplication, hasOpportunity }: { proposal: StoredProposal; messageId: string; locale: Locale; copy: AdminCopy["jobs"]; hasApplication: boolean; hasOpportunity: boolean }) {
  const a = copy.assistant;
  const d = copy.detail;
  const apply = (label: string, prepare = false, variant: "default" | "outline" = "default") => (
    <form action={applyProposalAction}>
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="messageId" value={messageId} />
      <input type="hidden" name="proposalId" value={proposal.id} />
      <input type="hidden" name="prepare" value={String(prepare)} />
      <SubmitButton size="sm" variant={variant}>{label}</SubmitButton>
    </form>
  );
  let body: React.ReactNode = null;
  let actions: React.ReactNode = null;
  if (proposal.type === "opportunity") {
    const posting = proposal.data;
    body = (
      <div className="space-y-1">
        <p className="font-medium">{posting.title || "—"} · {posting.company || "—"}</p>
        <p className="text-muted-foreground">{[posting.location, copy.workModes[posting.workMode], copy.channels[posting.channel], posting.deadline, posting.contactName, posting.contactEmail, posting.contactHandle].filter(Boolean).join(" · ")}</p>
        {posting.requirements.length ? <ul className="mt-2 list-disc pl-5">{posting.requirements.map((item, index) => <li key={index}>{item.text}</li>)}</ul> : null}
      </div>
    );
    actions = <>{apply(a.createApplication, true)}{apply(a.createOpportunity, false, "outline")}</>;
  } else if (proposal.type === "requirements") {
    body = <ul className="list-disc pl-5">{proposal.data.map((item, index) => <li key={index}><span className="text-muted-foreground">{copy.requirementKinds[item.kind]}:</span> {item.text}</li>)}</ul>;
    actions = hasOpportunity ? apply(a.saveRequirements) : null;
  } else if (proposal.type === "document") {
    const data = proposal.data;
    body = data.kind === "message" ? (
      <div>
        <p className="font-medium">{d.messageChannels[data.channel]}</p>
        <p className="mt-2 whitespace-pre-line">{messagePlainText({ ...data.content, name: "" })}</p>
      </div>
    ) : (
      <div>
        <p className="font-medium">{data.content.title} <span className="font-normal text-muted-foreground">· {d.purposes[data.purpose]}</span></p>
        {data.content.sections.map((section, index) => (
          <div key={index} className="mt-2">
            {section.heading ? <p className="font-medium">{section.heading}</p> : null}
            {section.paragraphs.map((paragraph, position) => <p key={position} className="whitespace-pre-line">{paragraph}</p>)}
            {section.bullets.length ? <ul className="list-disc pl-5">{section.bullets.map((bullet, position) => <li key={position}>{bullet}</li>)}</ul> : null}
          </div>
        ))}
      </div>
    );
    actions = hasApplication ? apply(a.saveDocument) : <p className="text-xs text-muted-foreground">{a.needsApplication}</p>;
  } else if (proposal.type === "status") {
    body = <p>{copy.applicationStatuses[proposal.data.status]}{proposal.data.note ? ` · ${proposal.data.note}` : ""}</p>;
    actions = hasApplication ? apply(a.applyStatus) : null;
  }
  return (
    <section className="rounded-2xl border border-border bg-card p-4 text-sm leading-6">
      <div className="mb-2 flex items-center justify-between gap-2">
        <Badge>{a.proposals[proposal.type]}</Badge>
        {proposal.appliedAt ? <span className="flex items-center gap-1 text-xs text-muted-foreground"><CheckIcon className="size-3.5" aria-hidden="true" />{a.applied}</span> : null}
      </div>
      <div className="max-h-96 overflow-y-auto">{body}</div>
      {!proposal.appliedAt && actions ? <div className="mt-3 flex flex-wrap gap-2">{actions}</div> : null}
    </section>
  );
}
