import "server-only";

import { AgentTaskStatus, JobApplicationStatus, JobEventKind, JobOpportunityStatus, MailboxMessageStatus, MailboxStatus } from "@/generated/prisma/client";
import { runnerOnlineMs } from "@/data/agent-tasks";
import { isJobSchemaMissing } from "@/data/jobs";
import { markDigestSent, readNotificationSettings, type NotificationSettingsData } from "@/data/notifications";
import type { AlertItem, AlertSection } from "@/emails/owner-alert";
import type { Locale } from "@/i18n/config";
import { anyAiProviderConfigured } from "@/lib/ai/providers";
import { alertMailer, isDocumentGenerationEnabled, isGmailSyncEnabled, isJobSearchEnabled, isMcpEnabled } from "@/lib/platform/features";
import { platformFlag } from "@/lib/platform/settings";
import { getPrisma } from "@/lib/prisma";

import { alertCopy, deliveryProblems, formatAlertDate, type DeliveryStatus } from "./copy";
import { sendOwnerEmail, type DeliveryResult } from "./deliver";
import type { AlertType } from "./preferences";
import { adminUrl, emailSite } from "./site";

// The daily summary: what happened since the last one, for every alert the owner
// sends to the summary, plus what currently needs attention. Built from the
// database only; nothing is fetched from outside.

export type DigestSection = AlertSection & { type: AlertType; count: number };

const perSection = 5;
const importantMail = new Set(["interview", "offer", "rejection", "recruiter"]);
const hour = 60 * 60_000;

const describe = (...parts: Array<string | null | undefined>) => parts.filter(Boolean).join(" · ");
const clip = (value: string, length = 160) => (value.length > length ? `${value.slice(0, length - 1)}…` : value);

// A null path leaves the section without its own link: each item already has one.
function section(type: AlertType, locale: Locale, items: AlertItem[], path: string | null, total = items.length): DigestSection | null {
  if (!total) return null;
  const copy = alertCopy[locale].digest;
  const shown = items.slice(0, perSection);
  const link = path === null ? undefined : { label: copy.links[type], href: adminUrl(locale, path) };
  return { type, count: total, title: copy.sections[type], items: shown, more: total - shown.length || undefined, link };
}

// A job search table that is still missing leaves its section out.
async function jobs<T>(query: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await query();
  } catch (error) {
    if (isJobSchemaMissing(error)) return fallback;
    throw error;
  }
}

export async function buildDigest({ since, now, settings }: { since: Date; now: Date; settings: NotificationSettingsData }): Promise<DigestSection[]> {
  const { locale, preferences, timeZone } = settings;
  const copy = alertCopy[locale].digest;
  const wants = (type: AlertType) => preferences[type] === "digest";
  const prisma = getPrisma();
  const jobsEnabled = await isJobSearchEnabled();
  const sections: Array<DigestSection | null> = [];

  if (jobsEnabled && wants("new_matches")) {
    const rows = await jobs(() => prisma.jobOpportunity.findMany({
      where: { status: JobOpportunityStatus.NEW, createdAt: { gt: since }, match: { path: ["score"], gte: settings.minScore } },
      select: { id: true, company: true, title: true, location: true, match: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    }), []);
    const score = (match: unknown) => (match && typeof match === "object" && typeof (match as { score?: unknown }).score === "number" ? (match as { score: number }).score : 0);
    const items = rows
      .sort((a, b) => score(b.match) - score(a.match))
      .map((row): AlertItem => ({ title: describe(row.title, row.company), detail: describe(copy.score(score(row.match)), row.location), href: adminUrl(locale, `/jobs/opportunities/${row.id}`) }));
    sections.push(section("new_matches", locale, items, `/jobs?min=${settings.minScore}`));
  }

  if (jobsEnabled && wants("follow_ups")) {
    const where = { nextFollowUpAt: { lte: now }, status: { in: [JobApplicationStatus.APPLIED, JobApplicationStatus.IN_PROCESS] } };
    const [rows, total] = await jobs(() => Promise.all([
      prisma.jobApplication.findMany({ where, orderBy: { nextFollowUpAt: "asc" }, take: perSection, select: { id: true, company: true, role: true, nextFollowUpAt: true } }),
      prisma.jobApplication.count({ where }),
    ]), [[], 0] as const);
    const items = rows.map((row): AlertItem => ({
      title: describe(row.role, row.company),
      detail: row.nextFollowUpAt ? copy.dueSince(formatAlertDate(row.nextFollowUpAt, locale, timeZone)) : null,
      href: adminUrl(locale, `/jobs/applications/${row.id}`),
    }));
    sections.push(section("follow_ups", locale, items, "/jobs/applications", total));
  }

  if (jobsEnabled && wants("mailbox")) {
    const rows = await jobs(() => prisma.mailboxMessage.findMany({
      where: { createdAt: { gt: since } },
      orderBy: { receivedAt: "desc" },
      take: 100,
      select: { subject: true, status: true, classification: true },
    }), []);
    // Only what the owner should see: pending suggestions and personal replies. The
    // body is never stored; the summary is the classifier's one sentence.
    const items = rows.flatMap((row): AlertItem[] => {
      const classification = (row.classification ?? {}) as { category?: unknown; summary?: unknown };
      const category = typeof classification.category === "string" ? classification.category : null;
      if (row.status !== MailboxMessageStatus.PENDING && !(category && importantMail.has(category))) return [];
      const label = category ? copy.categories[category] ?? category : copy.pending;
      return [{ title: clip(row.subject || "—", 120), detail: describe(label, typeof classification.summary === "string" ? clip(classification.summary) : null), href: adminUrl(locale, "/jobs/inbox") }];
    });
    sections.push(section("mailbox", locale, items, "/jobs/inbox"));
  }

  if (jobsEnabled && wants("cv_viewed")) {
    const rows = await jobs(() => prisma.jobApplicationEvent.findMany({
      where: { kind: JobEventKind.CV_VIEWED, occurredAt: { gt: since } },
      orderBy: { occurredAt: "desc" },
      take: 100,
      select: { data: true, application: { select: { id: true, company: true, role: true } } },
    }), []);
    const items = rows.map((row): AlertItem => {
      const data = (row.data ?? {}) as { document?: unknown };
      return { title: describe(row.application.role, row.application.company), detail: typeof data.document === "string" ? data.document : null, href: adminUrl(locale, `/jobs/applications/${row.application.id}`) };
    });
    sections.push(section("cv_viewed", locale, items, "/jobs/applications"));
  }

  if (jobsEnabled && wants("agent_task")) {
    const rows = await jobs(() => prisma.agentTask.findMany({
      where: { status: { in: [AgentTaskStatus.DONE, AgentTaskStatus.FAILED] }, finishedAt: { gt: since } },
      orderBy: { finishedAt: "desc" },
      take: 100,
      select: { status: true, opportunity: { select: { company: true, title: true } }, application: { select: { company: true, role: true } } },
    }), []);
    const items = rows.map((row): AlertItem => ({
      title: row.application ? describe(row.application.role, row.application.company) : describe(row.opportunity?.title, row.opportunity?.company) || "—",
      detail: row.status === AgentTaskStatus.DONE ? copy.taskDone : copy.taskFailed,
      href: adminUrl(locale, "/jobs/tasks"),
    }));
    sections.push(section("agent_task", locale, items, "/jobs/tasks"));
  }

  if (jobsEnabled && wants("delivery_problem")) {
    const rows = await jobs(() => prisma.jobApplicationEvent.findMany({
      where: { kind: JobEventKind.EMAIL_DELIVERY, occurredAt: { gt: since } },
      orderBy: { occurredAt: "desc" },
      take: 100,
      select: { data: true, application: { select: { id: true, company: true, role: true } } },
    }), []);
    const items = rows.flatMap((row): AlertItem[] => {
      const data = (row.data ?? {}) as { status?: unknown; to?: unknown };
      const status = data.status as DeliveryStatus;
      if (!deliveryProblems.includes(status)) return [];
      return [{ title: describe(row.application.role, row.application.company), detail: describe(typeof data.to === "string" ? data.to : null, alertCopy[locale].statuses[status]), href: adminUrl(locale, `/jobs/applications/${row.application.id}`) }];
    });
    sections.push(section("delivery_problem", locale, items, "/jobs/applications"));
  }

  if (wants("system")) sections.push(section("system", locale, await systemIssues(locale, now, jobsEnabled), null));

  return sections.filter((item): item is DigestSection => item !== null);
}

// Current problems, not events: they repeat each day until they are fixed.
async function systemIssues(locale: Locale, now: Date, jobsEnabled: boolean): Promise<AlertItem[]> {
  const copy = alertCopy[locale].digest.system;
  const prisma = getPrisma();
  const issues: AlertItem[] = [];

  if (await isGmailSyncEnabled()) {
    const connection = await jobs(() => prisma.mailboxConnection.findUnique({ where: { key: "main" }, select: { status: true } }), null);
    if (connection?.status === MailboxStatus.ERROR) issues.push({ title: copy.gmail, href: adminUrl(locale, "/jobs/search") });
  }
  if (jobsEnabled) {
    const failing = await jobs(() => prisma.jobSource.count({ where: { enabled: true, lastError: { not: null } } }), 0);
    if (failing) issues.push({ title: copy.sources(failing), href: adminUrl(locale, "/jobs/search") });
    const [waiting, runner] = await jobs(() => Promise.all([
      prisma.agentTask.count({ where: { status: AgentTaskStatus.PENDING, createdAt: { lt: new Date(now.getTime() - hour) } } }),
      prisma.agentRunner.findFirst({ where: { lastSeenAt: { gt: new Date(now.getTime() - runnerOnlineMs) } }, select: { name: true } }),
    ]), [0, null] as const);
    if (waiting && !runner) issues.push({ title: copy.runner(waiting), href: adminUrl(locale, "/jobs/tasks") });
  }
  if (await isMcpEnabled()) {
    const expiring = await jobs(() => prisma.accessToken.count({ where: { revokedAt: null, expiresAt: { gt: now, lt: new Date(now.getTime() + 7 * 24 * hour) } } }), 0);
    if (expiring) issues.push({ title: copy.tokens(expiring), href: adminUrl(locale, "/settings#mcp") });
  }
  if (await platformFlag("PROJECT_INTEGRATION_ENABLED")) {
    const latest = await prisma.projectSyncJob.findMany({ distinct: ["projectId"], orderBy: [{ projectId: "asc" }, { createdAt: "desc" }], select: { status: true } });
    const failed = latest.filter((job) => job.status === "FAILED").length;
    if (failed) issues.push({ title: copy.sync(failed), href: adminUrl(locale, "/projects") });
  }
  if ((jobsEnabled || (await isDocumentGenerationEnabled())) && !(await anyAiProviderConfigured())) {
    issues.push({ title: copy.ai, href: adminUrl(locale, "/settings#ai") });
  }
  return issues;
}

export type DigestResult = { status: DeliveryResult | "disabled" | "unavailable" | "empty"; items: number };

// manual: "send me the summary now" from Settings. It covers the last 24 hours and
// does not move the window of the daily summary.
export async function sendDailyDigest({ now = new Date(), manual = false }: { now?: Date; manual?: boolean } = {}): Promise<DigestResult> {
  const mailer = await alertMailer();
  if (!mailer) return { status: "disabled", items: 0 };
  const settings = await readNotificationSettings();
  if (!settings.available) return { status: "unavailable", items: 0 };
  const since = manual || !settings.lastDigestAt ? new Date(now.getTime() - 24 * hour) : new Date(settings.lastDigestAt);
  const sections = await buildDigest({ since, now, settings });
  const items = sections.reduce((total, item) => total + item.count, 0);
  if (!items) {
    if (!manual) await markDigestSent(now);
    return { status: "empty", items: 0 };
  }
  const { locale } = settings;
  const copy = alertCopy[locale];
  const status = await sendOwnerEmail(mailer, {
    kind: "digest",
    dedupeKey: manual ? `digest-manual:${now.toISOString()}` : `digest:${now.toISOString().slice(0, 10)}`,
    subject: copy.digest.subject(formatAlertDate(now, locale, settings.timeZone)),
    content: {
      locale,
      site: await emailSite(locale),
      marker: copy.digestMarker,
      title: copy.digest.title,
      intro: manual ? copy.digest.manualIntro(items) : copy.digest.intro(items),
      sections,
      action: { label: copy.digest.links.system, href: adminUrl(locale, "") },
      settingsUrl: adminUrl(locale, "/settings#alerts"),
    },
  });
  if (status === "sent" && !manual) await markDigestSent(now);
  return { status, items };
}
