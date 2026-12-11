import "server-only";

import { randomUUID } from "node:crypto";

import { readNotificationSettings } from "@/data/notifications";
import { testMailer } from "@/lib/platform/features";

import { alertCopy } from "./copy";
import { sendOwnerEmail, type DeliveryResult } from "./deliver";
import { adminUrl, emailSite } from "./site";

// "Send a test" in Settings: one email to the owner from the chosen sender, to check
// the domain, the key and the inbox before relying on them.
export async function sendSenderCheck(sender: "alerts" | "applications"): Promise<DeliveryResult | "unconfigured"> {
  const mailer = await testMailer(sender);
  if (!mailer) return "unconfigured";
  const { locale } = await readNotificationSettings();
  const copy = alertCopy[locale];
  const text = copy.test[sender];
  return sendOwnerEmail(mailer, {
    kind: "test",
    dedupeKey: `test:${randomUUID()}`,
    subject: text.subject,
    content: {
      locale,
      site: await emailSite(locale),
      marker: copy.instantMarker,
      title: text.title,
      intro: text.intro,
      sections: [{ title: copy.test.section, items: [{ title: mailer.from, detail: copy.test.from }, { title: mailer.to, detail: copy.test.to }] }],
      action: null,
      settingsUrl: adminUrl(locale, "/settings#alerts"),
    },
  });
}
