import { Body, Button, Container, Head, Hr, Html, Link, Preview, Section, Text } from "react-email";

import type { Locale } from "@/i18n/config";

// Application email sent with Resend after the owner reviewed it. Documents go
// as private, expiring links instead of attachments.
export type ApplicationEmailProps = {
  locale: Locale;
  body: string;
  senderName: string;
  documents: Array<{ title: string; url: string }>;
  signature: Array<{ label: string; url: string | null }>;
};

const copy = {
  es: { documents: "Documentos", open: "Abrir", linkNote: "Los enlaces son privados y caducan." },
  en: { documents: "Documents", open: "Open", linkNote: "These links are private and expire." },
};

export function ApplicationEmail({ locale, body, senderName, documents, signature }: ApplicationEmailProps) {
  const text = copy[locale];
  const paragraphs = body.split(/\r?\n\s*\r?\n/).map((paragraph) => paragraph.trim()).filter(Boolean);
  return (
    <Html lang={locale}>
      <Head />
      <Preview>{paragraphs[0]?.slice(0, 140) ?? senderName}</Preview>
      <Body style={{ backgroundColor: "#ffffff", color: "#111111", fontFamily: "Helvetica, Arial, sans-serif" }}>
        <Container style={{ maxWidth: "600px", padding: "24px" }}>
          {paragraphs.map((paragraph, index) => (
            <Text key={index} style={{ fontSize: "15px", lineHeight: "24px", whiteSpace: "pre-line", margin: "0 0 16px" }}>
              {paragraph}
            </Text>
          ))}
          {documents.length > 0 && (
            <Section style={{ marginTop: "24px", border: "1px solid #e5e5e5", borderRadius: "12px", padding: "16px" }}>
              <Text style={{ fontSize: "12px", letterSpacing: "0.08em", textTransform: "uppercase", color: "#555555", margin: "0 0 12px" }}>{text.documents}</Text>
              {documents.map((document) => (
                <Section key={document.url} style={{ marginBottom: "10px" }}>
                  <Text style={{ fontSize: "14px", margin: "0 0 6px" }}>{document.title}</Text>
                  <Button href={document.url} style={{ backgroundColor: "#111111", color: "#ffffff", borderRadius: "8px", padding: "8px 14px", fontSize: "13px" }}>
                    {text.open}
                  </Button>
                </Section>
              ))}
              <Text style={{ fontSize: "12px", color: "#777777", margin: "8px 0 0" }}>{text.linkNote}</Text>
            </Section>
          )}
          <Hr style={{ borderColor: "#e5e5e5", margin: "28px 0 16px" }} />
          <Text style={{ fontSize: "14px", fontWeight: 600, margin: "0 0 4px" }}>{senderName}</Text>
          {signature.map((item) => (
            <Text key={item.label} style={{ fontSize: "13px", color: "#555555", margin: "0 0 2px" }}>
              {item.url ? <Link href={item.url} style={{ color: "#555555" }}>{item.label}</Link> : item.label}
            </Text>
          ))}
        </Container>
      </Body>
    </Html>
  );
}

export function applicationEmailText({ locale, body, senderName, documents, signature }: ApplicationEmailProps) {
  const text = copy[locale];
  const links = documents.length ? `\n\n${text.documents}:\n${documents.map((document) => `- ${document.title}: ${document.url}`).join("\n")}\n${text.linkNote}` : "";
  const footer = [senderName, ...signature.map((item) => (item.url && item.url !== item.label ? `${item.label}: ${item.url}` : item.label))].join("\n");
  return `${body.trim()}${links}\n\n--\n${footer}`;
}
