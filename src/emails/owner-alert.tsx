import { Button, Heading, Hr, Link, Section, Text } from "react-email";

import type { Locale } from "@/i18n/config";

import { EmailFrame, emailStyles, type EmailSite } from "./email-frame";

// One template for single alerts and for the daily summary: a title, a short intro
// and sections of items that link back to the admin panel.

export type AlertItem = { title: string; detail?: string | null; href?: string | null };
export type AlertSection = { title: string; items: AlertItem[]; more?: number; link?: { label: string; href: string } | null };
export type OwnerAlertProps = {
  locale: Locale;
  site: EmailSite;
  marker: string;
  title: string;
  intro: string;
  sections: AlertSection[];
  action?: { label: string; href: string } | null;
  settingsUrl: string;
};

const copy = {
  es: {
    detail: "PORTAFOLIO / AVISOS",
    more: (count: number) => `y ${count} más`,
    footer: "Recibes este correo porque activaste los avisos de tu portafolio.",
    settings: "Elegir qué avisos recibir",
  },
  en: {
    detail: "PORTFOLIO / ALERTS",
    more: (count: number) => `and ${count} more`,
    footer: "You get this email because you turned on your portfolio's alerts.",
    settings: "Choose which alerts you get",
  },
} as const;

export function OwnerAlertEmail({ locale, site, marker, title, intro, sections, action, settingsUrl }: OwnerAlertProps) {
  const labels = copy[locale];

  return (
    <EmailFrame
      locale={locale}
      preview={intro}
      detail={labels.detail}
      site={site}
      footer={<>{labels.footer} <Link href={settingsUrl} style={{ color: "#fafafa" }}>{labels.settings}</Link></>}
    >
      <Text style={emailStyles.marker}>{marker}</Text>
      <Heading style={emailStyles.heading}>{title}</Heading>
      <Text style={emailStyles.intro}>{intro}</Text>

      {sections.map((section, index) => (
        <Section key={index} style={{ margin: "0" }}>
          <Hr style={emailStyles.divider} />
          <Text style={emailStyles.label}>{section.title}</Text>
          {section.items.map((item, itemIndex) => (
            <Section key={itemIndex} style={{ margin: "0 0 16px" }}>
              <Text style={itemTitle}>
                {item.href ? <Link href={item.href} style={{ color: "#171717", textDecoration: "underline" }}>{item.title}</Link> : item.title}
              </Text>
              {item.detail ? <Text style={itemDetail}>{item.detail}</Text> : null}
            </Section>
          ))}
          {section.more ? <Text style={itemDetail}>{labels.more(section.more)}</Text> : null}
          {section.link ? (
            <Text style={{ margin: "8px 0 0" }}>
              <Link href={section.link.href} style={sectionLink}>{section.link.label} →</Link>
            </Text>
          ) : null}
        </Section>
      ))}

      {action ? (
        <Section style={{ margin: "32px 0 0" }}>
          <Button href={action.href} style={emailStyles.button}>{action.label}</Button>
        </Section>
      ) : null}
    </EmailFrame>
  );
}

export function ownerAlertText({ locale, title, intro, sections, action, settingsUrl }: OwnerAlertProps) {
  const labels = copy[locale];
  const parts = [title, intro];
  for (const section of sections) {
    const lines = section.items.map((item) => `- ${item.title}${item.detail ? ` (${item.detail})` : ""}${item.href ? `\n  ${item.href}` : ""}`);
    if (section.more) lines.push(`- ${labels.more(section.more)}`);
    if (section.link) lines.push(`${section.link.label}: ${section.link.href}`);
    parts.push(`${section.title.toUpperCase()}\n${lines.join("\n")}`);
  }
  if (action) parts.push(`${action.label}: ${action.href}`);
  parts.push(`${labels.footer}\n${labels.settings}: ${settingsUrl}`);
  return parts.join("\n\n");
}

const itemTitle = {
  color: "#171717",
  fontSize: "16px",
  fontWeight: "600",
  lineHeight: "24px",
  margin: "0",
  wordBreak: "break-word" as const,
};

const itemDetail = {
  color: "#525252",
  fontSize: "14px",
  lineHeight: "22px",
  margin: "2px 0 0",
  wordBreak: "break-word" as const,
};

const sectionLink = {
  color: "#171717",
  fontSize: "14px",
  fontWeight: "700",
  textDecoration: "none",
};
