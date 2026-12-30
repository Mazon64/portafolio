"use client";

import { CheckIcon, CopyIcon, LinkIcon, LoaderCircleIcon, MailIcon, SaveIcon, SendIcon, SparklesIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";

import { keepValues } from "@/components/admin/keep-form-values";
import { FormStatus, fieldClassName } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import {
  addNoteAction,
  createShareLinkAction,
  generateApplicationDocumentsAction,
  generateTextDocumentAction,
  markApplicationSentAction,
  saveTextDocumentAction,
  sendApplicationEmailAction,
  updateApplicationAction,
  type ApplicationDocumentsState,
  type FormState,
  type SendState,
  type ShareState,
  type TextDocumentState,
} from "@/app/(admin)/admin/[lang]/(protected)/jobs/actions";
import { ApplicationDraftEditor, GenerationStatus } from "@/app/(admin)/admin/[lang]/(protected)/documents/document-workspace";
import type { AdminCopy } from "@/i18n/admin";
import { jobsCopy } from "@/i18n/admin/jobs";
import type { Locale } from "@/i18n/config";
import { customPurposes, messageChannels, messageLimits, type MessageChannel } from "@/lib/documents/schemas";
import { jobPortals } from "@/lib/jobs/vocabulary";
import { applicationChannels, applicationStatuses, type ApplicationChannelName, type ApplicationStatusName } from "@/lib/jobs/schemas";
import type { JobPortalName } from "@/lib/jobs/vocabulary";
import type { TextDocumentDraft } from "@/lib/documents/text-documents";

type JobsCopy = AdminCopy["jobs"];
type ArtifactOption = { id: string; title: string; kind: string; archived: boolean };

function useRefreshOn(statuses: string[], status: string) {
  const router = useRouter();
  useEffect(() => {
    if (statuses.includes(status)) router.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);
}

export function CopyButton({ value, copy }: { value: string; copy: Pick<JobsCopy["detail"], "copy" | "copied"> }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }}
    >
      {copied ? <CheckIcon /> : <CopyIcon />}
      {copied ? copy.copied : copy.copy}
    </Button>
  );
}

// ---------------------------------------------------------------------------

export function OverviewForm({ locale, application }: {
  locale: Locale;
  application: { id: string; updatedAt: string; status: ApplicationStatusName; channel: ApplicationChannelName | null; portal: JobPortalName | null; contactName: string | null; contactEmail: string | null; nextFollowUpAt: string | null };
}) {
  const copy = jobsCopy[locale].jobs;
  const [state, action, pending] = useActionState<FormState, FormData>(updateApplicationAction, { status: "idle" });
  useRefreshOn(["success"], state.status);
  const d = copy.detail;
  return (
    <form action={action} {...keepValues(state.status)} className="space-y-4">
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="id" value={application.id} />
      <input type="hidden" name="updatedAt" value={state.version ?? application.updatedAt} />
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2 disabled:opacity-60">
        <label className="text-sm font-medium">
          {d.status}
          <select name="status" defaultValue={application.status} className={fieldClassName}>
            {applicationStatuses.map((status) => <option key={status} value={status}>{copy.applicationStatuses[status]}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">
          {copy.applications.channel}
          <select name="channel" defaultValue={application.channel ?? ""} className={fieldClassName}>
            <option value="">—</option>
            {applicationChannels.map((channel) => <option key={channel} value={channel}>{copy.channels[channel]}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">
          {d.portal}
          <select name="portal" defaultValue={application.portal ?? ""} className={fieldClassName}>
            <option value="">—</option>
            {jobPortals.map((portal) => <option key={portal} value={portal}>{copy.portals[portal]}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">
          {d.nextFollowUp}
          <input type="date" name="nextFollowUpAt" defaultValue={application.nextFollowUpAt?.slice(0, 10) ?? ""} className={fieldClassName} />
        </label>
        <label className="text-sm font-medium sm:col-span-2">{copy.applications.contactName}<input name="contactName" defaultValue={application.contactName ?? ""} className={fieldClassName} /></label>
        <label className="text-sm font-medium sm:col-span-2">{copy.applications.contactEmail}<input name="contactEmail" type="email" defaultValue={application.contactEmail ?? ""} className={fieldClassName} /></label>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>{pending ? <LoaderCircleIcon className="animate-spin" /> : <SaveIcon />}{pending ? d.saving : d.save}</Button>
        {state.status !== "idle" ? <FormStatus tone={state.status === "success" ? "success" : "error"} className="py-2">{copy.status[state.status]}</FormStatus> : null}
      </div>
    </form>
  );
}

export function NoteForm({ locale, applicationId }: { locale: Locale; applicationId: string }) {
  const copy = jobsCopy[locale].jobs;
  const form = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<FormState, FormData>(async (previous, formData) => {
    const result = await addNoteAction(previous, formData);
    if (result.status === "success") form.current?.reset();
    return result;
  }, { status: "idle" });
  return (
    <form ref={form} action={action} {...keepValues(state.status)} className="space-y-3">
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="id" value={applicationId} />
      <label className="block text-sm font-medium">
        {copy.detail.note}
        <textarea name="note" rows={3} required maxLength={4000} className={fieldClassName} />
      </label>
      <Button type="submit" size="sm" variant="outline" disabled={pending}>{copy.detail.addNote}</Button>
      {state.status !== "idle" && state.status !== "success" ? <FormStatus tone="error">{copy.status[state.status]}</FormStatus> : null}
    </form>
  );
}

export function ShareLinkCreator({ locale, applicationId, artifacts, defaultDays }: { locale: Locale; applicationId: string; artifacts: ArtifactOption[]; defaultDays: number }) {
  const copy = jobsCopy[locale].jobs;
  const [state, action, pending] = useActionState<ShareState, FormData>(createShareLinkAction, { status: "idle" });
  const d = copy.detail;
  if (!artifacts.length) return null;
  return (
    <div className="space-y-3">
      <form action={action} {...keepValues(state.status)} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="lang" value={locale} />
        <input type="hidden" name="applicationId" value={applicationId} />
        <label className="min-w-40 flex-1 text-sm font-medium">
          {d.linkDocument}
          <select name="artifactId" className={fieldClassName}>
            {artifacts.map((artifact) => <option key={artifact.id} value={artifact.id}>{artifact.title}</option>)}
          </select>
        </label>
        <label className="w-28 text-sm font-medium">
          {d.linkExpiry}
          <input name="days" type="number" min={1} max={180} defaultValue={defaultDays} className={fieldClassName} />
        </label>
        <Button type="submit" variant="outline" disabled={pending}>{pending ? <LoaderCircleIcon className="animate-spin" /> : <LinkIcon />}{d.createLink}</Button>
      </form>
      {state.status === "success" && state.url ? (
        <div className="rounded-xl border border-emerald-700/20 bg-emerald-700/10 p-3 text-sm">
          <p className="font-medium">{d.linkCreated}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded bg-background px-2 py-1 font-mono text-xs">{state.url}</code>
            <CopyButton value={state.url} copy={d} />
          </div>
        </div>
      ) : state.status !== "idle" ? <FormStatus tone="error">{copy.status[state.status]}</FormStatus> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Documents

export function GenerateDocumentsPanel({ locale, documentsCopy, applicationId, defaultLocale, enabled }: { locale: Locale; documentsCopy: AdminCopy["documents"]; applicationId: string; defaultLocale: Locale; enabled: boolean }) {
  const copy = jobsCopy[locale].jobs;
  const [state, action, pending] = useActionState<ApplicationDocumentsState, FormData>(generateApplicationDocumentsAction, { status: "idle" });
  const d = copy.detail;
  return (
    <div>
      <form action={action} {...keepValues(state.status)} className="space-y-3">
        <input type="hidden" name="lang" value={locale} />
        <input type="hidden" name="applicationId" value={applicationId} />
        <fieldset disabled={pending || !enabled} className="grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)] disabled:opacity-60">
          <label className="text-sm font-medium">
            {documentsCopy.locale}
            <select name="locale" defaultValue={defaultLocale} className={fieldClassName}><option value="es">ES</option><option value="en">EN</option></select>
          </label>
          <label className="text-sm font-medium">{d.generateNotes}<input name="notes" maxLength={4000} className={fieldClassName} /></label>
        </fieldset>
        <Button type="submit" disabled={pending || !enabled}>{pending ? <LoaderCircleIcon className="animate-spin" /> : <SparklesIcon />}{pending ? d.generating : d.generate}</Button>
      </form>
      {pending ? <GenerationStatus copy={documentsCopy} /> : null}
      {state.status !== "idle" && state.status !== "generated" ? <FormStatus tone="error" className="mt-3">{copy.status[state.status]}</FormStatus> : null}
      {state.applicationDraft ? (
        <ApplicationDraftEditor key={state.applicationDraft.draftId} draft={state.applicationDraft} locale={locale} copy={documentsCopy} savedHref={`/admin/${locale}/jobs/applications/${applicationId}`} />
      ) : null}
    </div>
  );
}

export function TextDocumentPanel({ locale, applicationId, defaultLocale, enabled }: { locale: Locale; applicationId: string; defaultLocale: Locale; enabled: boolean }) {
  const copy = jobsCopy[locale].jobs;
  const [state, action, pending] = useActionState<TextDocumentState, FormData>(generateTextDocumentAction, { status: "idle" });
  const [kind, setKind] = useState<"message" | "custom">("message");
  const [dismissed, setDismissed] = useState<string | null>(null);
  const d = copy.detail;
  const draft = state.draft && state.draft.draftId !== dismissed ? state.draft : null;
  return (
    <div>
      <form action={action} {...keepValues(state.status)} className="space-y-3">
        <input type="hidden" name="lang" value={locale} />
        <input type="hidden" name="applicationId" value={applicationId} />
        <fieldset disabled={pending || !enabled} className="grid gap-3 sm:grid-cols-3 disabled:opacity-60">
          <label className="text-sm font-medium">
            {d.kind}
            <select name="kind" value={kind} onChange={(event) => setKind(event.target.value as "message" | "custom")} className={fieldClassName}>
              <option value="message">{d.kinds.message}</option>
              <option value="custom">{d.kinds.custom}</option>
            </select>
          </label>
          {kind === "message" ? (
            <label className="text-sm font-medium">
              {d.channel}
              <select name="channel" defaultValue="linkedin_dm" className={fieldClassName}>
                {messageChannels.map((channel) => <option key={channel} value={channel}>{d.messageChannels[channel]}</option>)}
              </select>
            </label>
          ) : (
            <label className="text-sm font-medium">
              {d.purpose}
              <select name="purpose" defaultValue="screening_answers" className={fieldClassName}>
                {customPurposes.map((purpose) => <option key={purpose} value={purpose}>{d.purposes[purpose]}</option>)}
              </select>
            </label>
          )}
          <label className="text-sm font-medium">
            ES / EN
            <select name="locale" defaultValue={defaultLocale} className={fieldClassName}><option value="es">ES</option><option value="en">EN</option></select>
          </label>
          <label className="text-sm font-medium sm:col-span-3">
            {d.instructions}
            <textarea name="instructions" rows={3} maxLength={4000} className={fieldClassName} />
            <span className="mt-1 block text-xs font-normal text-muted-foreground">{d.instructionsHint}</span>
          </label>
        </fieldset>
        <Button type="submit" variant="outline" disabled={pending || !enabled}>{pending ? <LoaderCircleIcon className="animate-spin" /> : <SparklesIcon />}{pending ? d.generating : d.generateText}</Button>
      </form>
      {state.status !== "idle" && state.status !== "generated" ? <FormStatus tone="error" className="mt-3">{copy.status[state.status as keyof JobsCopy["status"]]}</FormStatus> : null}
      {draft ? <TextDraftEditor key={draft.draftId} locale={locale} copy={copy} draft={draft} onDiscard={() => setDismissed(draft.draftId)} /> : null}
    </div>
  );
}

function TextDraftEditor({ locale, copy, draft, onDiscard }: { locale: Locale; copy: JobsCopy; draft: TextDocumentDraft; onDiscard: () => void }) {
  const [state, action, pending] = useActionState<TextDocumentState, FormData>(saveTextDocumentAction, { status: "idle" });
  const [body, setBody] = useState(draft.message?.body ?? "");
  useRefreshOn(["saved"], state.status);
  const d = copy.detail;
  if (state.status === "saved") return <FormStatus tone="success" className="mt-4">{d.textStatus.saved}</FormStatus>;
  const limit = draft.channel ? messageLimits[draft.channel as MessageChannel] : 0;
  const hidden: Record<string, string> = {
    lang: locale,
    draftId: draft.draftId,
    applicationId: draft.applicationId,
    locale: draft.locale,
    kind: draft.kind,
    channel: draft.channel ?? "",
    purpose: draft.purpose ?? "",
    instructions: draft.instructions,
    sourceHash: draft.sourceHash,
    model: draft.model,
    proof: draft.proof,
  };
  return (
    <form action={action} {...keepValues(state.status)} className="mt-6 space-y-4 border-t border-border pt-6">
      {Object.entries(hidden).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <div className="rounded-2xl border border-dashed border-border bg-muted/30 p-4">
        <p className="font-semibold">{d.draftTitle}</p>
        <p className="mt-1 text-sm text-muted-foreground">{d.draftDescription}</p>
      </div>
      <fieldset disabled={pending} className="space-y-4 disabled:opacity-60">
        {draft.message ? (
          <>
            <label className="block text-sm font-medium">{d.recipient}<input name="recipient" maxLength={200} className={fieldClassName} /></label>
            {draft.channel === "email" ? <label className="block text-sm font-medium">{d.subject}<input name="subject" defaultValue={draft.message.subject} maxLength={200} className={fieldClassName} /></label> : <input type="hidden" name="subject" value="" />}
            <label className="block text-sm font-medium">{d.greeting}<input name="greeting" defaultValue={draft.message.greeting} maxLength={200} className={fieldClassName} /></label>
            <label className="block text-sm font-medium">
              {d.body}
              <textarea name="body" value={body} onChange={(event) => setBody(event.target.value)} rows={9} required className={fieldClassName} aria-describedby="message-length" />
              <span id="message-length" className={`mt-1 block text-xs font-normal ${body.length > limit ? "text-destructive" : "text-muted-foreground"}`}>{d.characters(body.length, limit)}</span>
            </label>
            <label className="block text-sm font-medium">{d.closing}<input name="closing" defaultValue={draft.message.closing} maxLength={200} className={fieldClassName} /></label>
          </>
        ) : draft.custom ? (
          <>
            <label className="block text-sm font-medium">{d.documentTitle}<input name="title" defaultValue={draft.custom.title} required maxLength={200} className={fieldClassName} /></label>
            <label className="block text-sm font-medium">{d.recipient}<input name="recipient" defaultValue={draft.custom.recipient} maxLength={200} className={fieldClassName} /></label>
            {draft.custom.sections.map((section, index) => (
              <fieldset key={index} className="space-y-2 rounded-xl border border-border p-4">
                <legend className="px-1 font-mono text-xs text-muted-foreground">{d.section} {index + 1}</legend>
                <label className="block text-sm font-medium">{d.sectionHeading}<input name="sectionHeading" defaultValue={section.heading} maxLength={200} className={fieldClassName} /></label>
                <label className="block text-sm font-medium">
                  {d.sectionBody}
                  <textarea name="sectionBody" rows={6} defaultValue={[section.paragraphs.join("\n\n"), section.bullets.map((bullet) => `- ${bullet}`).join("\n")].filter(Boolean).join("\n\n")} className={fieldClassName} />
                </label>
              </fieldset>
            ))}
            <p className="text-xs text-muted-foreground">{d.sectionHint}</p>
          </>
        ) : null}
        {state.status !== "idle" ? <FormStatus tone="error">{copy.status[state.status as keyof JobsCopy["status"]]}</FormStatus> : null}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={pending || (draft.message !== null && body.length > limit)}>{pending ? <LoaderCircleIcon className="animate-spin" /> : <SaveIcon />}{d.saveDraft}</Button>
          <Button type="button" variant="ghost" onClick={onDiscard}><XIcon />{d.discard}</Button>
        </div>
      </fieldset>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Sending

export type SendContext = {
  applicationId: string;
  updatedAt: string;
  requestKey: string;
  company: string;
  role: string;
  sourceUrl: string | null;
  contactEmail: string | null;
  contactName: string | null;
  defaultChannel: ApplicationChannelName | null;
  artifacts: ArtifactOption[];
  messages: Array<{ id: string; title: string; channel: string; subject: string; text: string }>;
  sender: { configured: boolean; from: string | null; replyTo: string | null; name: string };
  signature: { email: string | null; portfolio: string | null; social: string[] };
  sharing: { email: boolean; portfolioUrl: boolean; socialLinks: boolean; linkExpiryDays: number };
};

export function SendPanel({ locale, context }: { locale: Locale; context: SendContext }) {
  const copy = jobsCopy[locale].jobs;
  const [mode, setMode] = useState<"email" | "manual">(context.defaultChannel === "email" || (context.contactEmail && !context.defaultChannel) ? "email" : "manual");
  const d = copy.detail;
  return (
    <div className="space-y-5">
      <div role="tablist" aria-label={d.sendTitle} className="inline-flex rounded-xl border border-border p-1">
        {(["email", "manual"] as const).map((value) => (
          <button
            key={value}
            role="tab"
            type="button"
            aria-selected={mode === value}
            onClick={() => setMode(value)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${mode === value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}
          >
            {d.sendModes[value]}
          </button>
        ))}
      </div>
      {mode === "email" ? <EmailForm locale={locale} copy={copy} context={context} /> : <ManualForm locale={locale} copy={copy} context={context} />}
    </div>
  );
}

function sendMessage(copy: JobsCopy, status: SendState["status"]) {
  if (status in copy.detail.sendStatus) return copy.detail.sendStatus[status as keyof JobsCopy["detail"]["sendStatus"]];
  return copy.status[status as keyof JobsCopy["status"]];
}

function EmailForm({ locale, copy, context }: { locale: Locale; copy: JobsCopy; context: SendContext }) {
  const [state, action, pending] = useActionState<SendState, FormData>(sendApplicationEmailAction, { status: "idle" });
  useRefreshOn(["sent"], state.status);
  const d = copy.detail;
  // An archived document no longer opens from a private link.
  const shareable = context.artifacts.filter((artifact) => !artifact.archived);
  const emailMessage = context.messages.find((message) => message.channel === "email") ?? context.messages[0];
  const [to, setTo] = useState(context.contactEmail ?? "");
  const [subject, setSubject] = useState(emailMessage?.subject || `${context.role} · ${context.company}`);
  const [body, setBody] = useState(emailMessage?.text ?? "");
  const [selected, setSelected] = useState<string[]>(() => shareable.filter((artifact) => artifact.kind === "ATS_CV").slice(0, 1).map((artifact) => artifact.id));
  const [sharing, setSharing] = useState(context.sharing);
  const [confirmed, setConfirmed] = useState(false);

  if (!context.sender.configured) return <FormStatus tone="warning">{d.senderMissing}</FormStatus>;
  if (state.status === "sent") return <FormStatus tone="success">{d.sendStatus.sent}</FormStatus>;

  const signature = [
    sharing.email && context.signature.email,
    sharing.portfolioUrl && context.signature.portfolio,
    ...(sharing.socialLinks ? context.signature.social : []),
  ].filter(Boolean) as string[];

  return (
    <form action={action} {...keepValues(state.status)} className="space-y-5">
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="applicationId" value={context.applicationId} />
      <input type="hidden" name="updatedAt" value={context.updatedAt} />
      <input type="hidden" name="requestKey" value={context.requestKey} />
      <fieldset disabled={pending} className="space-y-4 disabled:opacity-60">
        <label className="block text-sm font-medium">{d.to}<input name="to" type="email" required value={to} onChange={(event) => { setTo(event.target.value); setConfirmed(false); }} className={fieldClassName} /></label>
        <label className="block text-sm font-medium">{d.subject}<input name="subject" required maxLength={200} value={subject} onChange={(event) => { setSubject(event.target.value); setConfirmed(false); }} className={fieldClassName} /></label>
        {context.messages.length > 1 ? (
          <label className="block text-sm font-medium">
            {d.useMessage}
            <select className={fieldClassName} defaultValue={emailMessage?.id} onChange={(event) => {
              const message = context.messages.find((item) => item.id === event.target.value);
              if (message) { setBody(message.text); if (message.subject) setSubject(message.subject); setConfirmed(false); }
            }}>
              {context.messages.map((message) => <option key={message.id} value={message.id}>{message.title}</option>)}
            </select>
          </label>
        ) : null}
        <label className="block text-sm font-medium">{d.emailBody}<textarea name="body" required minLength={20} rows={10} value={body} onChange={(event) => { setBody(event.target.value); setConfirmed(false); }} className={fieldClassName} /></label>
        {shareable.length ? (
          <fieldset>
            <legend className="text-sm font-medium">{d.attach}</legend>
            <div className="mt-2 space-y-2">
              {shareable.map((artifact) => (
                <label key={artifact.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="artifactId" value={artifact.id} checked={selected.includes(artifact.id)} onChange={(event) => { setSelected(event.target.checked ? [...selected, artifact.id] : selected.filter((id) => id !== artifact.id)); setConfirmed(false); }} />
                  {artifact.title}
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}
        <fieldset>
          <legend className="text-sm font-medium">{d.sharing}</legend>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" name="shareEmail" checked={sharing.email} onChange={(event) => setSharing({ ...sharing, email: event.target.checked })} />{d.shareEmail}</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="sharePortfolio" checked={sharing.portfolioUrl} onChange={(event) => setSharing({ ...sharing, portfolioUrl: event.target.checked })} />{d.sharePortfolio}</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="shareSocial" checked={sharing.socialLinks} onChange={(event) => setSharing({ ...sharing, socialLinks: event.target.checked })} />{d.shareSocial}</label>
          </div>
          <label className="mt-3 block w-40 text-sm font-medium">{d.linkExpiry}<input name="linkExpiryDays" type="number" min={1} max={180} defaultValue={sharing.linkExpiryDays} className={fieldClassName} /></label>
        </fieldset>
      </fieldset>

      <section aria-label={d.preview} className="rounded-2xl border border-border bg-muted/30 p-5 text-sm">
        <p className="font-mono text-xs tracking-[0.16em] text-muted-foreground">{d.preview.toUpperCase()}</p>
        <dl className="mt-3 grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3 gap-y-1">
          <dt className="text-muted-foreground">{d.previewFrom}</dt><dd className="break-words">{context.sender.from}</dd>
          {context.sender.replyTo ? <><dt className="text-muted-foreground">{d.previewReplyTo}</dt><dd className="break-words">{context.sender.replyTo}</dd></> : null}
          <dt className="text-muted-foreground">{d.to}</dt><dd className="break-words font-medium">{to || "—"}</dd>
          <dt className="text-muted-foreground">{d.subject}</dt><dd className="break-words font-medium">{subject}</dd>
        </dl>
        <div className="mt-4 rounded-xl bg-background p-4 whitespace-pre-line">{body}</div>
        {selected.length ? (
          <ul className="mt-3 space-y-1">
            {shareable.filter((artifact) => selected.includes(artifact.id)).map((artifact) => <li key={artifact.id} className="flex items-center gap-2"><LinkIcon className="size-3.5" aria-hidden="true" />{artifact.title}</li>)}
          </ul>
        ) : null}
        <div className="mt-4 border-t border-border pt-3 text-muted-foreground">
          <p className="font-medium text-foreground">{context.sender.name}</p>
          {signature.map((line) => <p key={line}>{line}</p>)}
        </div>
      </section>

      <label className="flex items-start gap-3 rounded-xl border border-border p-4 text-sm font-medium">
        <input type="checkbox" name="confirm" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-0.5" />
        {d.confirm}
      </label>
      {state.status !== "idle" ? <FormStatus tone="error">{sendMessage(copy, state.status)}</FormStatus> : null}
      <Button type="submit" disabled={pending || !confirmed || !to}>{pending ? <LoaderCircleIcon className="animate-spin" /> : <MailIcon />}{pending ? d.sending : d.send}</Button>
    </form>
  );
}

function ManualForm({ locale, copy, context }: { locale: Locale; copy: JobsCopy; context: SendContext }) {
  const [state, action, pending] = useActionState<SendState, FormData>(markApplicationSentAction, { status: "idle" });
  useRefreshOn(["marked"], state.status);
  const [confirmed, setConfirmed] = useState(false);
  const d = copy.detail;
  if (state.status === "marked") return <FormStatus tone="success">{d.sendStatus.marked}</FormStatus>;
  const channel = context.defaultChannel && context.defaultChannel !== "email" ? context.defaultChannel : "portal";
  return (
    <form action={action} {...keepValues(state.status)} className="space-y-5">
      <input type="hidden" name="lang" value={locale} />
      <input type="hidden" name="applicationId" value={context.applicationId} />
      <input type="hidden" name="updatedAt" value={context.updatedAt} />
      <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
        <li>{d.stepOpen}{context.sourceUrl ? <> <a href={context.sourceUrl} target="_blank" rel="noreferrer" className="font-medium text-foreground underline underline-offset-4">{d.openPosting}</a></> : null}</li>
        <li>{d.stepDocuments}</li>
        <li>{d.stepMessage}</li>
        <li>{d.stepMark}</li>
      </ol>
      {context.messages.length ? (
        <div className="space-y-2">
          {context.messages.map((message) => (
            <div key={message.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm">
              <span className="min-w-0 truncate">{message.title}</span>
              <CopyButton value={message.text} copy={d} />
            </div>
          ))}
        </div>
      ) : null}
      <fieldset disabled={pending} className="space-y-4 disabled:opacity-60">
        <label className="block text-sm font-medium">
          {copy.applications.channel}
          <select name="channel" defaultValue={channel} className={fieldClassName}>
            {(["portal", "direct_message", "referral", "other"] as const).map((value) => <option key={value} value={value}>{copy.channels[value]}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium">
          {d.destination}
          <input name="destination" defaultValue={context.sourceUrl ?? ""} maxLength={500} className={fieldClassName} />
          <span className="mt-1 block text-xs font-normal text-muted-foreground">{d.destinationHint}</span>
        </label>
        {context.artifacts.length ? (
          <fieldset>
            <legend className="text-sm font-medium">{d.sharedDocuments}</legend>
            <div className="mt-2 space-y-2">
              {context.artifacts.map((artifact) => (
                <label key={artifact.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="artifactId" value={artifact.id} />{artifact.title}</label>
              ))}
            </div>
          </fieldset>
        ) : null}
        <label className="block text-sm font-medium">{d.sentMessage}<textarea name="message" rows={5} maxLength={8000} defaultValue={context.messages[0]?.text ?? ""} className={fieldClassName} /></label>
      </fieldset>
      <label className="flex items-start gap-3 rounded-xl border border-border p-4 text-sm font-medium">
        <input type="checkbox" name="confirm" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-0.5" />
        {d.confirm}
      </label>
      {state.status !== "idle" ? <FormStatus tone="error">{sendMessage(copy, state.status)}</FormStatus> : null}
      <Button type="submit" disabled={pending || !confirmed}>{pending ? <LoaderCircleIcon className="animate-spin" /> : <SendIcon />}{d.markSent}</Button>
    </form>
  );
}
