import { InboxIcon, MailIcon } from "lucide-react";

import { formatDate } from "@/components/admin/jobs/job-ui";
import { MailboxSyncButton } from "@/components/admin/jobs/mailbox-sync";
import { SubmitButton } from "@/components/admin/submit-button";
import { Badge, EmptyState, FormStatus, SectionCard, fieldButtonClassName, fieldClassName } from "@/components/admin/ui";
import { buttonVariants } from "@/components/ui/button";
import { isGmailSyncEnabled } from "@/lib/platform/features";
import { listApplications } from "@/data/jobs";
import { adminCopy, type AdminCopy } from "@/i18n/admin";
import { hasLocale, type Locale } from "@/i18n/config";
import { listInbox, readMailbox, type InboxMessage } from "@/lib/jobs/mailbox";
import { activeApplicationStatuses } from "@/lib/jobs/schemas";
import { disconnectMailboxAction, resolveInboxAction } from "./actions";

export default async function InboxPage({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ lang }, query] = await Promise.all([params, searchParams]);
  if (!hasLocale(lang)) return null;
  const copy = adminCopy[lang].jobs;
  const i = copy.inbox;
  const enabled = await isGmailSyncEnabled();
  const [mailbox, messages, applications] = await Promise.all([readMailbox(), listInbox(), listApplications({ statuses: activeApplicationStatuses })]);
  const pending = messages.filter((message) => message.status === "pending");
  const recent = messages.filter((message) => message.status !== "pending");
  const options = applications.map((application) => ({ id: application.id, label: `${application.role} · ${application.company}` }));

  return (
    <div className="space-y-6">
      {query.gmail === "connected" ? <FormStatus tone="success">{i.connected}</FormStatus> : null}
      {query.gmail === "error" ? <FormStatus tone="error">{i.oauthError}</FormStatus> : null}
      <SectionCard title={i.title} description={i.description}>
        {!enabled ? <FormStatus tone="info">{i.unavailable}</FormStatus> : mailbox ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="text-sm">
              <p><span className="text-muted-foreground">{i.connectedAs}</span> <span className="font-medium">{mailbox.email}</span></p>
              <p className="text-muted-foreground">{i.lastSync}: {formatDate(mailbox.lastSyncedAt, lang, true) ?? i.never}</p>
              {mailbox.status === "error" ? <p className="mt-1 text-destructive">{i.needsReconnect}</p> : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {mailbox.status === "error" ? <a href={`/api/integrations/google/start?lang=${lang}`} className={buttonVariants()}><MailIcon />{i.connect}</a> : <MailboxSyncButton locale={lang} />}
              <form action={disconnectMailboxAction}>
                <input type="hidden" name="lang" value={lang} />
                <SubmitButton variant="ghost">{i.disconnect}</SubmitButton>
              </form>
            </div>
          </div>
        ) : (
          <a href={`/api/integrations/google/start?lang=${lang}`} className={buttonVariants()}><MailIcon />{i.connect}</a>
        )}
      </SectionCard>

      {pending.length === 0 && recent.length === 0 ? (
        <EmptyState icon={<InboxIcon />} title={i.emptyTitle} description={i.emptyDescription} />
      ) : (
        <>
          {pending.length ? <ul className="space-y-3">{pending.map((message) => <MessageCard key={message.id} message={message} locale={lang} copy={copy} options={options} />)}</ul> : null}
          {recent.length ? (
            <details className="rounded-2xl border border-border p-4">
              <summary className="cursor-pointer text-sm font-semibold">{i.recent} <span className="font-mono text-xs text-muted-foreground">{recent.length}</span></summary>
              <ul className="mt-4 space-y-3">{recent.map((message) => <MessageCard key={message.id} message={message} locale={lang} copy={copy} options={options} />)}</ul>
            </details>
          ) : null}
        </>
      )}
    </div>
  );
}

function MessageCard({ message, locale, copy, options }: { message: InboxMessage; locale: Locale; copy: AdminCopy["jobs"]; options: Array<{ id: string; label: string }> }) {
  const i = copy.inbox;
  const classification = message.classification;
  return (
    <li className="rounded-2xl border border-border bg-card p-5 transition-opacity duration-300 has-data-pending:opacity-60">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium">{message.subject || "—"}</p>
          <p className="truncate text-sm text-muted-foreground">{message.from} · {formatDate(message.receivedAt, locale, true)}</p>
        </div>
        {classification ? <Badge tone={classification.category === "rejection" ? "info" : classification.category === "offer" || classification.category === "interview" ? "success" : "info"}>{i.categories[classification.category]}</Badge> : null}
      </div>
      <p className="mt-3 text-sm leading-6 text-foreground/80">{message.snippet}</p>
      {classification?.summary ? <p className="mt-2 text-sm"><span className="text-muted-foreground">{i.suggestion}:</span> {classification.summary}{classification.suggestedStatus ? ` → ${copy.applicationStatuses[classification.suggestedStatus]}` : ""}</p> : null}
      {classification?.jobs ? <p className="mt-1 text-sm text-muted-foreground">{i.alertJobs(classification.jobs)}</p> : null}
      {message.status === "pending" ? (
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <form action={resolveInboxAction} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="lang" value={locale} />
            <input type="hidden" name="id" value={message.id} />
            <input type="hidden" name="decision" value="accept" />
            <label className="text-sm font-medium">
              <span className="sr-only">{i.linkTo}</span>
              <select name="applicationId" defaultValue={message.applicationId ?? ""} className={`${fieldClassName} mt-0!`}>
                <option value="">{i.noApplication}</option>
                {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
              </select>
            </label>
            <SubmitButton className={fieldButtonClassName}>{i.accept}</SubmitButton>
          </form>
          <form action={resolveInboxAction}>
            <input type="hidden" name="lang" value={locale} />
            <input type="hidden" name="id" value={message.id} />
            <input type="hidden" name="decision" value="ignore" />
            <SubmitButton variant="ghost" className={fieldButtonClassName}>{i.ignore}</SubmitButton>
          </form>
        </div>
      ) : null}
    </li>
  );
}
