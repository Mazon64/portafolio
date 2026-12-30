import "server-only";

import { createHash } from "node:crypto";
import { Resend } from "resend";

import { addApplicationEvent, createShareLink, getApplication, lastEmailSentId, recordApplicationSent, type SharingDefaults } from "@/data/jobs";
import { getCvContent } from "@/data/portfolio";
import { getSiteIdentity } from "@/data/site";
import { ApplicationEmail, applicationEmailText } from "@/emails/application-email";
import type { Locale } from "@/i18n/config";
import { applicationSender } from "@/lib/platform/features";

// Sending is always an explicit owner action: the admin shows the exact email,
// asks for confirmation and only then calls this module.

export async function shareUrl(locale: Locale, token: string) {
  const identity = await getSiteIdentity(locale);
  const base = identity.siteUrl ?? process.env.SITE_URL ?? "http://localhost:3000";
  return new URL(`/${locale}/cv/s/${token}`, base).href;
}

export async function signatureFor(locale: Locale, sharing: Pick<SharingDefaults, "email" | "portfolioUrl" | "socialLinks">) {
  const [portfolio, identity] = await Promise.all([getCvContent(locale), getSiteIdentity(locale)]);
  const lines: Array<{ label: string; url: string | null }> = [];
  if (sharing.email && portfolio.profile.email) lines.push({ label: portfolio.profile.email, url: `mailto:${portfolio.profile.email}` });
  if (sharing.portfolioUrl && identity.siteUrl) lines.push({ label: identity.domain ?? identity.siteUrl, url: identity.siteUrl });
  if (sharing.socialLinks) for (const link of portfolio.profile.socialLinks) lines.push({ label: link.label, url: link.url });
  return { name: portfolio.profile.fullName, replyTo: portfolio.profile.email, lines };
}

export type SendRequest = {
  applicationId: string;
  expected: string;
  to: string;
  subject: string;
  body: string;
  artifactIds: string[];
  sharing: SharingDefaults;
  followUpDays: number;
  requestKey: string;
};

export type SendResult = "sent" | "duplicate" | "conflict" | "not-found" | "unconfigured" | "invalid-document" | "failed" | "uncertain";

// Without a clear answer from Resend the email may already be on its way.
function isUncertain(error: { name: string; statusCode?: number | null }) {
  return error.statusCode == null || error.statusCode >= 500 || error.name === "concurrent_idempotent_requests";
}

export async function sendApplicationEmail(request: SendRequest): Promise<SendResult> {
  const sender = await applicationSender();
  if (!sender) return "unconfigured";
  const application = await getApplication(request.applicationId);
  if (!application) return "not-found";
  // A repeated submission of the same reviewed email does nothing.
  if (application.events.some((event) => event.kind === "email_sent" && event.data?.requestKey === request.requestKey)) return "duplicate";
  if (application.updatedAt !== request.expected) return "conflict";
  const artifacts = request.artifactIds.map((id) => application.artifacts.find((artifact) => artifact.id === id));
  if (artifacts.some((artifact) => !artifact || artifact.status === "archived")) return "invalid-document";

  const locale = application.locale;
  // Retries before the send is recorded rebuild the same email: same links and, below,
  // the same idempotency key, so Resend delivers it once (it keeps keys for 24 hours).
  const attempt = `after:${(await lastEmailSentId(application.id)) ?? "none"}`;
  const documents: Array<{ title: string; url: string; linkId: string; artifactId: string }> = [];
  for (const artifact of artifacts) {
    const link = await createShareLink(application.id, artifact!.id, request.sharing.linkExpiryDays, attempt);
    if (!link) return "invalid-document";
    documents.push({ title: artifact!.title, url: await shareUrl(locale, link.token), linkId: link.id, artifactId: artifact!.id });
  }
  const signature = await signatureFor(locale, request.sharing);
  const props = { locale, body: request.body, senderName: signature.name, documents, signature: signature.lines };
  const envelope = { from: sender.from, to: [request.to], ...(signature.replyTo ? { replyTo: signature.replyTo } : {}), subject: request.subject };
  const idempotencyKey = `application:${createHash("sha256").update(JSON.stringify([application.id, attempt, envelope, props])).digest("hex").slice(0, 48)}`;
  const delivery = await new Resend(sender.apiKey).emails.send({
    ...envelope,
    react: ApplicationEmail(props),
    text: applicationEmailText(props),
    tags: [{ name: "category", value: "application" }],
  }, { idempotencyKey }).catch((error: unknown) => ({ data: null, error: { name: "request", statusCode: null, message: error instanceof Error ? error.message : "unknown" } }));
  if (delivery.error) {
    console.error("Application email failed", delivery.error.name, delivery.error.message);
    return isUncertain(delivery.error) ? "uncertain" : "failed";
  }
  const snapshot = {
    channel: "email",
    requestKey: request.requestKey,
    providerId: delivery.data?.id ?? null,
    to: request.to,
    subject: request.subject,
    body: request.body,
    documents: documents.map(({ title, linkId, artifactId }) => ({ title, linkId, artifactId })),
    shared: { email: request.sharing.email, portfolioUrl: request.sharing.portfolioUrl, socialLinks: request.sharing.socialLinks, linkExpiryDays: request.sharing.linkExpiryDays },
    sentAt: new Date().toISOString(),
  };
  const saved = await recordApplicationSent(application.id, { expected: request.expected, channel: "email", snapshot, followUpDays: request.followUpDays, kind: "email_sent" });
  // The email left even if the record lost a race; keep the history complete.
  // A simultaneous submission got the same delivery from Resend and already recorded it.
  if (!saved) {
    const latest = await getApplication(application.id);
    if (snapshot.providerId && latest?.events.some((event) => event.kind === "email_sent" && event.data?.providerId === snapshot.providerId)) return "duplicate";
    await addApplicationEvent(application.id, "email_sent", "user", snapshot);
  }
  return "sent";
}
