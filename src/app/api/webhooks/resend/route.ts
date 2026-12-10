import { Resend } from "resend";

import { recordEmailDelivery } from "@/data/jobs";
import { markNotificationBounced } from "@/data/notifications";
import { deliveryProblems, type DeliveryStatus } from "@/lib/notifications/copy";
import { notifyDeliveryProblem } from "@/lib/notifications/instant";
import { alertLater } from "@/lib/notifications/later";
import { resendWebhook } from "@/lib/platform/features";
import { boundedBody } from "@/lib/projects/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 128_000;

const statuses: Record<string, DeliveryStatus> = {
  "email.delivered": "delivered",
  "email.delivery_delayed": "delayed",
  "email.bounced": "bounced",
  "email.complained": "complained",
  "email.failed": "failed",
  "email.suppressed": "suppressed",
};

type EmailEventData = {
  email_id?: unknown;
  to?: unknown;
  bounce?: { message?: unknown };
  failed?: { reason?: unknown };
  suppressed?: { message?: unknown };
};

// Delivery reports from Resend, signed with the webhook secret saved in Settings.
// They add "delivered" or "bounced" to an application's timeline and, for problems,
// alert the owner; for an email to the owner they mark its history entry.
export async function POST(request: Request) {
  const configuration = await resendWebhook();
  if (!configuration) return new Response(null, { status: 503 });

  const header = (name: string) => request.headers.get(`svix-${name}`) ?? request.headers.get(`webhook-${name}`);
  const headers = { id: header("id"), timestamp: header("timestamp"), signature: header("signature") };
  if (!headers.id || !headers.timestamp || !headers.signature) return new Response(null, { status: 401 });

  let payload: string;
  try {
    payload = (await boundedBody(request, MAX_BODY_BYTES)).toString("utf8");
  } catch {
    return new Response(null, { status: 413 });
  }

  let event: { type: string; data: unknown };
  try {
    event = new Resend(configuration.apiKey).webhooks.verify({
      payload,
      headers: { id: headers.id, timestamp: headers.timestamp, signature: headers.signature },
      webhookSecret: configuration.secret,
    });
  } catch {
    return new Response(null, { status: 401 });
  }

  const status = statuses[event.type];
  const data = (event.data ?? {}) as EmailEventData;
  if (!status || typeof data.email_id !== "string") return Response.json({ status: "ignored" });

  const to = Array.isArray(data.to) && typeof data.to[0] === "string" ? data.to[0] : null;
  const reasonValue = data.bounce?.message ?? data.failed?.reason ?? data.suppressed?.message;
  const reason = typeof reasonValue === "string" ? reasonValue : null;
  const problem = deliveryProblems.includes(status);

  try {
    const recorded = await recordEmailDelivery({ emailId: data.email_id, webhookId: headers.id, status, to, reason });
    if (recorded) {
      if (problem && !recorded.duplicate) {
        const applicationId = recorded.applicationId;
        alertLater(() => notifyDeliveryProblem({ eventKey: headers.id!, applicationId, status, to: to ?? "—" }));
      }
      return Response.json({ status: "recorded" });
    }
    // Not an application: maybe an alert or a contact message to the owner.
    if (problem && (await markNotificationBounced(data.email_id, reason ?? status))) return Response.json({ status: "recorded" });
    return Response.json({ status: "ignored" });
  } catch (error) {
    console.error("Resend webhook failed", error instanceof Error ? error.name : "unknown");
    // A 5xx makes Resend retry later; the webhook id keeps the retry from repeating.
    return new Response(null, { status: 503 });
  }
}
