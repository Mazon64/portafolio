import "server-only";

import { createHash } from "node:crypto";
import { Resend } from "resend";

import { claimNotification, finishNotification } from "@/data/notifications";
import { OwnerAlertEmail, ownerAlertText, type OwnerAlertProps } from "@/emails/owner-alert";
import type { AlertMailer } from "@/lib/platform/features";

export type OwnerEmail = { kind: string; dedupeKey: string; subject: string; content: OwnerAlertProps };
export type DeliveryResult = "sent" | "duplicate" | "failed";

// Every email to the owner goes through here: it is reserved in the log first, so a
// retried job or a repeated request never sends it twice, and the result is kept
// for the history in Settings.
export async function sendOwnerEmail(mailer: AlertMailer, email: OwnerEmail): Promise<DeliveryResult> {
  if (!(await claimNotification(email.dedupeKey, email.kind))) return "duplicate";
  const idempotencyKey = `owner:${createHash("sha256").update(email.dedupeKey).digest("hex").slice(0, 48)}`;
  const delivery = await new Resend(mailer.apiKey).emails.send({
    from: mailer.from,
    to: [mailer.to],
    subject: email.subject.replace(/[\r\n]+/g, " ").slice(0, 200),
    react: OwnerAlertEmail(email.content),
    text: ownerAlertText(email.content),
    tags: [{ name: "category", value: "alert" }, { name: "kind", value: email.kind }],
  }, { idempotencyKey }).catch((error: unknown) => ({ data: null, error: { name: "request", message: error instanceof Error ? error.message : "unknown" } }));
  if (delivery.error) {
    console.error("Owner email failed", email.kind, delivery.error.name);
    await finishNotification(email.dedupeKey, { error: `${delivery.error.name}: ${delivery.error.message}` });
    return "failed";
  }
  await finishNotification(email.dedupeKey, { providerId: delivery.data?.id ?? null });
  return "sent";
}
