import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { notFound } from "next/navigation";
import { Analytics } from "@vercel/analytics/next";
import { brandOf } from "@/components/brand";
import { PointerGlow } from "@/components/pointer-glow";
import { SiteHeader } from "@/components/site-header";
import { ThemeProvider } from "@/components/theme-provider";
import { SiteChatProvider } from "@/components/chat/site-chat-context";
import { getSiteUrl } from "@/config/env";
import { hasLocale, locales } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { getSiteIdentity } from "@/data/site";
import { firstName } from "@/lib/site/identity";
import "../globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export const dynamicParams = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;

  if (!hasLocale(lang)) notFound();

  const identity = await getSiteIdentity(lang);
  const siteUrl = getSiteUrl();

  return {
    title: identity.metaTitle,
    description: identity.metaDescription,
    openGraph: {
      title: identity.metaTitle,
      description: identity.metaDescription,
      type: "website",
      locale: lang === "es" ? "es_MX" : "en_US",
      ...(identity.hero ? { images: [{ url: identity.hero.url, width: identity.hero.width, height: identity.hero.height }] } : {}),
    },
    ...(siteUrl && {
      metadataBase: siteUrl,
      alternates: {
        canonical: `/${lang}`,
        languages: {
          es: "/es",
          en: "/en",
          "x-default": "/",
        },
      },
    }),
  };
}

export default async function RootLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;

  if (!hasLocale(lang)) notFound();

  const [{ navigation, preferences }, identity] = await Promise.all([getDictionary(lang), getSiteIdentity(lang)]);
  const navigationItems = [
    { href: "#about", label: navigation.about },
    { href: "#skills", label: navigation.skills },
    { href: "#projects", label: navigation.projects },
    { href: "#experience", label: navigation.experience },
    { href: "#education", label: navigation.education },
    { href: "#contact", label: navigation.contact },
    { href: `/${lang}/cv`, label: navigation.cv },
  ];

  return (
    <html
      lang={lang}
      data-scroll-behavior="smooth"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col overflow-x-clip">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <SiteChatProvider locale={lang} ownerName={firstName(identity)}><div className="min-h-screen bg-background text-foreground">
            <a
              href="#main-content"
              data-print-hidden
              className="fixed top-3 left-3 z-50 -translate-y-20 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground shadow-lg transition-transform focus:translate-y-0 focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {navigation.skipToContent}
            </a>
            <SiteHeader
              locale={lang}
              brand={brandOf(identity)}
              navigation={navigationItems}
              labels={{
                menu: navigation.menu,
                menuDescription: navigation.menuDescription,
                close: navigation.close,
                ...preferences,
              }}
            />
            {children}
          </div></SiteChatProvider>
        </ThemeProvider>
        <PointerGlow />
        <Analytics />
      </body>
    </html>
  );
}
