import { Button, Heading, Hr, Section, Text } from "react-email";

import type { Locale } from "@/i18n/config";

import { EmailFrame, emailStyles, type EmailSite } from "./email-frame";

export type { EmailSite } from "./email-frame";

type ContactNotificationProps = {
  locale: Locale;
  name: string;
  email: string;
  message: string;
  site: EmailSite;
};

const copy = {
  es: {
    preview: (name: string) => `Nuevo mensaje de ${name} desde tu portafolio`,
    subject: (name: string) => `Nuevo mensaje del portafolio: ${name}`,
    marker: "/CONTACTO",
    brandDetail: "PORTAFOLIO / CONTACTO",
    title: "Nuevo mensaje",
    intro: "Recibiste un mensaje desde tu portafolio. Puedes responder directamente a este correo.",
    name: "Nombre",
    email: "Correo",
    message: "Mensaje",
    reply: (name: string) => `Responder a ${name}`,
    source: (site: string) => `Enviado desde la versión en español de ${site}`,
  },
  en: {
    preview: (name: string) => `New message from ${name} through your portfolio`,
    subject: (name: string) => `New portfolio message: ${name}`,
    marker: "/CONTACT",
    brandDetail: "PORTFOLIO / CONTACT",
    title: "New message",
    intro: "You received a message through your portfolio. You can reply directly to this email.",
    name: "Name",
    email: "Email",
    message: "Message",
    reply: (name: string) => `Reply to ${name}`,
    source: (site: string) => `Sent from the English version of ${site}`,
  },
} as const;

export function getContactEmailSubject(locale: Locale, name: string) {
  return copy[locale].subject(name.replace(/[\r\n]/g, " "));
}

export function getContactEmailText({
  locale,
  name,
  email,
  message,
  site,
}: ContactNotificationProps) {
  const labels = copy[locale];

  return `${labels.title}\n\n${labels.name}: ${name}\n${labels.email}: ${email}\n\n${labels.message}:\n${message}\n\n${labels.source(site.domain ?? site.brandName)}`;
}

export function ContactNotificationEmail({
  locale,
  name,
  email,
  message,
  site,
}: ContactNotificationProps) {
  const labels = copy[locale];

  return (
    <EmailFrame locale={locale} preview={labels.preview(name)} detail={labels.brandDetail} site={site} footer={labels.source(site.domain ?? site.brandName)}>
      <Text style={emailStyles.marker}>{labels.marker}</Text>
      <Heading style={emailStyles.heading}>{labels.title}</Heading>
      <Text style={emailStyles.intro}>{labels.intro}</Text>

      <Hr style={emailStyles.divider} />

      <Section style={{ margin: "0" }}>
        <Text style={emailStyles.label}>{labels.name}</Text>
        <Text style={emailStyles.value}>{name}</Text>
        <Text style={emailStyles.label}>{labels.email}</Text>
        <Text style={emailStyles.value}>{email}</Text>
      </Section>

      <Text style={{ ...emailStyles.label, marginTop: "8px" }}>{labels.message}</Text>
      <Section style={emailStyles.panel}>
        <Text style={emailStyles.panelText}>{message}</Text>
      </Section>

      <Button href={`mailto:${email}`} style={emailStyles.button}>
        {labels.reply(name)}
      </Button>
    </EmailFrame>
  );
}
