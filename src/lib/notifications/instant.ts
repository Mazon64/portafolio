import "server-only";

import { AgentTaskKind, AgentTaskStatus, JobEventKind } from "@/generated/prisma/client";
import { readNotificationSettings } from "@/data/notifications";
import { alertMailer } from "@/lib/platform/features";
import { getPrisma } from "@/lib/prisma";

import { alertCopy, type DeliveryStatus } from "./copy";
import { sendOwnerEmail, type DeliveryResult } from "./deliver";
import type { AlertType } from "./preferences";
import { adminUrl, emailSite } from "./site";

// Alerts sent as soon as something happens, when the owner chose "right away" for
// them. Each one checks the module and the preference before reading anything.

async function instantContext(type: AlertType) {
  const mailer = await alertMailer();
  if (!mailer) return null;
  const settings = await readNotificationSettings();
  if (!settings.available || settings.preferences[type] !== "instant") return null;
  const locale = settings.locale;
  return { mailer, locale, copy: alertCopy[locale], site: await emailSite(locale), settingsUrl: adminUrl(locale, "/settings#alerts") };
}

const clip = (value: string, length = 300) => (value.length > length ? `${value.slice(0, length - 1)}…` : value);
const describe = (role: string, company: string) => [role, company].filter(Boolean).join(" · ");

export async function notifyCvViewed(eventId: string): Promise<DeliveryResult | null> {
  const context = await instantContext("cv_viewed");
  if (!context) return null;
  const event = await getPrisma().jobApplicationEvent.findUnique({
    where: { id: eventId },
    select: { kind: true, data: true, application: { select: { id: true, company: true, role: true } } },
  });
  if (!event || event.kind !== JobEventKind.CV_VIEWED) return null;
  const data = (event.data ?? {}) as Record<string, unknown>;
  const { copy, locale } = context;
  const who = describe(event.application.role, event.application.company);
  const visitor = typeof data.visitor === "number" ? data.visitor : 1;
  return sendOwnerEmail(context.mailer, {
    kind: "cv_viewed",
    dedupeKey: `cv:${eventId}`,
    subject: copy.cvViewed.subject(who),
    content: {
      locale,
      site: context.site,
      marker: copy.instantMarker,
      title: copy.cvViewed.title,
      intro: copy.cvViewed.intro(who),
      sections: [{ title: copy.cvViewed.section, items: [{ title: typeof data.document === "string" ? data.document : who, detail: copy.cvViewed.visitor(visitor) }] }],
      action: { label: copy.cvViewed.action, href: adminUrl(locale, `/jobs/applications/${event.application.id}`) },
      settingsUrl: context.settingsUrl,
    },
  });
}

export async function notifyAgentTask(taskId: string): Promise<DeliveryResult | null> {
  const context = await instantContext("agent_task");
  if (!context) return null;
  const task = await getPrisma().agentTask.findUnique({
    where: { id: taskId },
    select: {
      kind: true,
      status: true,
      summary: true,
      error: true,
      opportunity: { select: { company: true, title: true } },
      application: { select: { company: true, role: true } },
    },
  });
  if (!task || (task.status !== AgentTaskStatus.DONE && task.status !== AgentTaskStatus.FAILED)) return null;
  const { copy, locale } = context;
  const outcome = task.status === AgentTaskStatus.DONE ? "done" : "failed";
  const who = task.application ? describe(task.application.role, task.application.company) : task.opportunity ? describe(task.opportunity.title, task.opportunity.company) : "";
  const kind = copy.agentTask.kinds[task.kind === AgentTaskKind.EVALUATE_OPPORTUNITY ? "evaluate_opportunity" : "prepare_application"];
  const what = who ? `${kind} · ${who}` : kind;
  const result = outcome === "done" ? task.summary : task.error;
  return sendOwnerEmail(context.mailer, {
    kind: "agent_task",
    dedupeKey: `task:${taskId}:${outcome}`,
    subject: copy.agentTask.subject[outcome](what),
    content: {
      locale,
      site: context.site,
      marker: copy.instantMarker,
      title: copy.agentTask.title[outcome],
      intro: copy.agentTask.intro[outcome],
      sections: [{ title: copy.agentTask.section, items: [{ title: what, detail: result ? clip(result) : null }] }],
      action: { label: copy.agentTask.action, href: adminUrl(locale, "/jobs/tasks") },
      settingsUrl: context.settingsUrl,
    },
  });
}

export async function notifyDeliveryProblem(input: { eventKey: string; applicationId: string; status: DeliveryStatus; to: string }): Promise<DeliveryResult | null> {
  const context = await instantContext("delivery_problem");
  if (!context) return null;
  const application = await getPrisma().jobApplication.findUnique({ where: { id: input.applicationId }, select: { id: true, company: true, role: true } });
  if (!application) return null;
  const { copy, locale } = context;
  return sendOwnerEmail(context.mailer, {
    kind: "delivery_problem",
    dedupeKey: `delivery:${input.eventKey}`,
    subject: copy.delivery.subject(input.to),
    content: {
      locale,
      site: context.site,
      marker: copy.instantMarker,
      title: copy.delivery.title,
      intro: copy.delivery.intro,
      sections: [{ title: copy.delivery.section, items: [{ title: describe(application.role, application.company), detail: `${input.to} · ${copy.statuses[input.status]}` }] }],
      action: { label: copy.delivery.action, href: adminUrl(locale, `/jobs/applications/${application.id}`) },
      settingsUrl: context.settingsUrl,
    },
  });
}
