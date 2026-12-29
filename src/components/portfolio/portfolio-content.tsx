import type { CSSProperties } from "react";
import { ArrowDownIcon, ArrowUpIcon, FileTextIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { getPortfolioContent } from "@/data/portfolio";
import { getSiteIdentity } from "@/data/site";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import { buildStructuredData, serializeStructuredData } from "@/lib/site/structured-data";

import { AboutSection } from "./about-section";
import { ContactSection } from "./contact-section";
import { PortfolioSection } from "./portfolio-section";
import { ProjectsSection } from "./projects-section";
import { SkillsSection } from "./skills-section";
import { TimelineSection } from "./timeline-section";

export async function PortfolioContent({
  locale,
  dictionary,
}: {
  locale: Locale;
  dictionary: Dictionary;
}) {
  const [portfolio, identity] = await Promise.all([getPortfolioContent(locale), getSiteIdentity(locale)]);
  const { profile } = portfolio;
  const photo = identity.showPhotoInHero ? identity.photo : null;

  const structuredData = buildStructuredData(locale, identity, portfolio);

  return (
    <>
      {structuredData ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeStructuredData(structuredData) }} /> : null}
      <section
        id="hero"
        data-glow
        className="relative isolate scroll-mt-16 overflow-clip"
      >
        {identity.hero ? (
          <div className="pointer-events-none absolute inset-0 -z-20" aria-hidden="true">
            <Image src={identity.hero.url} alt="" fill priority unoptimized sizes="100vw" className="object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-background via-background/85 to-background/45" />
          </div>
        ) : null}
        <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0 -z-10" />
        <div className="mx-auto flex min-h-[calc(100svh-4rem)] w-full max-w-[96rem] flex-col justify-end px-5 pt-20 pb-28 sm:px-8 lg:px-12">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-16">
            <div>
              <p className="enter mb-7 font-mono text-xs uppercase tracking-[0.22em] text-muted-foreground">
                {identity.heroEyebrow}
              </p>
              <h1 className="max-w-6xl text-balance font-heading text-[clamp(3.25rem,8.2vw,7.5rem)] font-semibold leading-[0.93] tracking-[-0.06em]">
                {profile.fullName.split(/\s+/).map((word, index) => (
                  <span key={`${word}-${index}`}>
                    <span className="enter inline-block" style={{ "--i": index + 1 } as CSSProperties}>{word}</span>{" "}
                  </span>
                ))}
              </h1>
              <p className="enter mt-7 font-heading text-xl font-medium text-muted-foreground sm:text-3xl sm:tracking-tight" style={{ "--i": 5 } as CSSProperties}>
                {profile.title}
              </p>
            </div>
            {photo ? (
              <Image
                src={photo.url}
                alt={profile.fullName}
                width={photo.width}
                height={photo.height}
                unoptimized
                priority
                className="enter order-first aspect-[4/5] w-36 rounded-3xl border border-border object-cover shadow-2xl sm:w-48 lg:order-none lg:w-72"
              />
            ) : null}
          </div>
          <div className="enter mt-12 flex flex-col gap-8 border-t border-border pt-8 lg:flex-row lg:items-center lg:justify-between" style={{ "--i": 7 } as CSSProperties}>
            <p className="max-w-xl text-pretty font-heading text-lg font-medium leading-7">
              {identity.heroHeading}
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href={`/${locale}/cv`}
                className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-foreground px-6 text-sm font-medium text-background transition-[background-color,scale] duration-300 hover:bg-foreground/85 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <FileTextIcon className="size-4" aria-hidden="true" />
                {dictionary.home.viewCv}
              </Link>
              <a
                href="#projects"
                className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-foreground/25 bg-background px-6 text-sm font-medium transition-[background-color,border-color,scale] duration-300 hover:border-foreground/50 hover:bg-muted active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                {dictionary.home.viewProjects}
                <ArrowDownIcon className="size-4 transition-transform duration-300 ease-swift group-hover:translate-y-0.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </section>

      <AboutSection
        copy={dictionary.sections.about}
        biography={profile.longBio}
      />

      <PortfolioSection id="skills" copy={dictionary.sections.skills}>
        <SkillsSection
          categories={portfolio.skillCategories}
          copy={dictionary.skillsCarousel}
        />
      </PortfolioSection>

      <PortfolioSection id="projects" copy={dictionary.sections.projects}>
        <ProjectsSection
          locale={locale}
          projects={portfolio.projects}
          copy={dictionary.projects}
        />
      </PortfolioSection>

      <PortfolioSection id="experience" copy={dictionary.sections.experience} layout="split">
        <TimelineSection
          locale={locale}
          items={portfolio.experience.map((item) => ({
            key: item.slug,
            title: item.role,
            subtitle: item.company,
            description: item.description,
            startDate: item.startDate,
            endDate: item.endDate,
          }))}
        />
      </PortfolioSection>

      <PortfolioSection id="education" copy={dictionary.sections.education} layout="split">
        <TimelineSection
          locale={locale}
          items={portfolio.education.map((item) => ({
            key: item.slug,
            title: item.degree,
            subtitle: item.institution,
            startDate: item.startDate,
            endDate: item.endDate,
          }))}
        />
      </PortfolioSection>

      <ContactSection profile={profile} copy={dictionary.contact} locale={locale} />

      <footer className="bg-foreground text-background">
        <div className="mx-auto flex w-full max-w-[96rem] flex-wrap items-center justify-between gap-x-8 gap-y-4 px-5 pt-8 pb-28 text-sm text-background/70 sm:px-8 sm:pb-10 lg:px-12">
          <span>{identity.brandName} · <span className="font-mono text-xs">{new Date().getFullYear()}</span></span>
          <div className="flex items-center gap-2 sm:mr-24">
            <Link
              href={`/${locale}/cv`}
              className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 font-medium text-background transition-colors hover:bg-background/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background/70"
            >
              <FileTextIcon className="size-4" aria-hidden="true" />
              {dictionary.home.viewCv}
            </Link>
            <a
              href="#hero"
              className="group inline-flex min-h-11 items-center gap-2 rounded-full px-4 font-medium text-background transition-colors hover:bg-background/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background/70"
            >
              {dictionary.navigation.backToTop}
              <ArrowUpIcon className="size-4 transition-transform duration-300 ease-swift group-hover:-translate-y-0.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </footer>
    </>
  );
}
