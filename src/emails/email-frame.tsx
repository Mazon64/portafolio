import type { ReactNode } from "react";
import { Body, Column, Container, Head, Html, Img, Link, Preview, Row, Section, Text } from "react-email";

import type { Locale } from "@/i18n/config";

// The site's identity as configured in Appearance. URLs are absolute.
export type EmailSite = { brandName: string; initials: string; url: string | null; domain: string | null; logoPngUrl: string | null };

// Shared layout of the emails the site writes to its owner: brand header, white
// card and a footer with the site's address. Tables and inline styles only.
export function EmailFrame({ locale, preview, detail, site, footer, children }: { locale: Locale; preview: string; detail: string; site: EmailSite; footer: ReactNode; children: ReactNode }) {
  const mark = site.logoPngUrl ? (
    <Img src={site.logoPngUrl} width="56" height="56" alt={site.brandName} style={{ display: "block", border: "0" }} />
  ) : (
    <Text style={monogram}>{site.initials}</Text>
  );

  return (
    <Html lang={locale}>
      <Head />
      <Preview>{preview}</Preview>
      <Body style={body}>
        <Container style={shell}>
          <Section style={wordmarkSection}>
            <Row>
              <Column style={{ width: "72px", verticalAlign: "middle" }}>
                {site.url ? <Link href={site.url}>{mark}</Link> : mark}
              </Column>
              <Column style={{ verticalAlign: "middle" }}>
                <Text style={wordmark}>{site.brandName}.</Text>
                <Text style={wordmarkDetail}>{detail}</Text>
              </Column>
            </Row>
          </Section>

          <Section style={card}>{children}</Section>

          <Section style={footerSection}>
            <Text style={footerText}>{footer}</Text>
            {site.url && site.domain ? (
              <Text style={footerLink}><Link href={site.url} style={{ color: "#fafafa", textDecoration: "none" }}>{site.domain}</Link></Text>
            ) : null}
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

export const emailStyles = {
  marker: {
    color: "#737373",
    fontFamily: "Courier New, monospace",
    fontSize: "11px",
    letterSpacing: "1.8px",
    margin: "0 0 20px",
  },
  heading: {
    color: "#171717",
    fontSize: "32px",
    fontWeight: "700",
    letterSpacing: "-2px",
    lineHeight: "1",
    margin: "0",
  },
  intro: {
    color: "#525252",
    fontSize: "16px",
    lineHeight: "26px",
    margin: "20px 0 0",
  },
  divider: {
    borderColor: "#d4d4d4",
    margin: "32px 0",
  },
  label: {
    color: "#737373",
    fontFamily: "Courier New, monospace",
    fontSize: "10px",
    letterSpacing: "1.5px",
    margin: "0 0 6px",
    textTransform: "uppercase" as const,
  },
  value: {
    color: "#171717",
    fontSize: "16px",
    fontWeight: "600",
    lineHeight: "24px",
    margin: "0 0 24px",
    wordBreak: "break-word" as const,
  },
  panel: {
    backgroundColor: "#ededeb",
    borderLeft: "3px solid #171717",
    borderRadius: "0 10px 10px 0",
    margin: "0 0 28px",
    padding: "18px 20px",
  },
  panelText: {
    color: "#262626",
    fontSize: "16px",
    lineHeight: "26px",
    margin: "0",
    whiteSpace: "pre-wrap" as const,
    wordBreak: "break-word" as const,
  },
  button: {
    backgroundColor: "#171717",
    borderRadius: "10px",
    color: "#fafafa",
    display: "inline-block",
    fontSize: "14px",
    fontWeight: "700",
    padding: "14px 20px",
    textDecoration: "none",
  },
};

const monogram = {
  backgroundColor: "#fafafa",
  borderRadius: "16px",
  color: "#171717",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  fontSize: "18px",
  fontWeight: "700",
  height: "56px",
  lineHeight: "56px",
  margin: "0",
  textAlign: "center" as const,
  width: "56px",
};

const body = {
  backgroundColor: "#171717",
  color: "#171717",
  fontFamily: "Arial, Helvetica, sans-serif",
  margin: "0",
  padding: "0",
};

const shell = {
  margin: "0 auto",
  maxWidth: "620px",
  padding: "40px 16px",
};

const wordmarkSection = {
  padding: "0 8px 24px",
};

const wordmark = {
  color: "#fafafa",
  fontSize: "18px",
  fontWeight: "700",
  letterSpacing: "-0.4px",
  margin: "0",
};

const wordmarkDetail = {
  color: "#a3a3a3",
  fontFamily: "Courier New, monospace",
  fontSize: "10px",
  letterSpacing: "2px",
  margin: "6px 0 0",
};

const card = {
  backgroundColor: "#fafafa",
  border: "1px solid #e5e5e5",
  borderRadius: "18px",
  padding: "28px 24px",
};

const footerSection = {
  padding: "22px 8px 0",
};

const footerText = {
  color: "#a3a3a3",
  fontSize: "12px",
  lineHeight: "18px",
  margin: "0",
};

const footerLink = {
  color: "#fafafa",
  fontFamily: "Courier New, monospace",
  fontSize: "11px",
  letterSpacing: "1px",
  margin: "8px 0 0",
};
