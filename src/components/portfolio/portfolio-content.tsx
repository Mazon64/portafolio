import { ArrowDownIcon, FileTextIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { BrandLogo, brandOf } from "@/components/brand";

import { getPortfolioContent } from "@/data/portfolio";
import { getSiteIdentity } from "@/data/site";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";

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

  return (
    <>
      <section
        id="hero"
        className="relative isolate scroll-mt-16 overflow-hidden border-b border-border"
      >
        {identity.hero ? (
          <div className="pointer-events-none absolute inset-0 -z-20" aria-hidden="true">
            <Image src={identity.hero.url} alt="" fill priority unoptimized sizes="100vw" className="object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-background via-background/85 to-background/45" />
          </div>
        ) : null}
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_75%_20%,color-mix(in_oklch,var(--foreground)_8%,transparent),transparent_32%)]" />
        <div className="mx-auto flex min-h-svh w-full max-w-[96rem] flex-col justify-end px-5 py-16 sm:px-8 sm:py-24 lg:px-12 lg:py-28 xl:min-h-[calc(100svh-4rem)]">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-16">
            <div>
              <p className="mb-8 font-mono text-xs uppercase tracking-[0.22em] text-muted-foreground">
                {identity.heroEyebrow}
              </p>
              <h1 className="max-w-6xl text-balance font-heading text-5xl font-semibold leading-[0.93] tracking-[-0.06em] sm:text-7xl lg:text-[6.5rem]">
                {profile.fullName}
              </h1>
              <p className="mt-7 font-heading text-xl font-medium sm:text-2xl">
                {profile.title}
              </p>
              <p className="mt-12 max-w-xl border-t border-border pt-6 font-heading text-lg font-medium leading-7">
                {identity.heroHeading}
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href={`/${locale}/cv`}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-foreground px-5 py-2.5 text-sm font-medium text-background transition-colors hover:bg-foreground/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <FileTextIcon className="size-4" aria-hidden="true" />
                  {dictionary.home.viewCv}
                </Link>
                <a
                  href="#projects"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border bg-background px-5 py-2.5 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {dictionary.home.viewProjects}
                  <ArrowDownIcon className="size-4" aria-hidden="true" />
                </a>
              </div>
            </div>
            {photo ? (
              <Image
                src={photo.url}
                alt={profile.fullName}
                width={photo.width}
                height={photo.height}
                unoptimized
                priority
                className="order-first aspect-[4/5] w-36 rounded-3xl border border-border object-cover sm:w-48 lg:order-none lg:w-72"
              />
            ) : null}
          </div>
        </div>
      </section>

      <AboutSection
        copy={dictionary.sections.about}
        biography={profile.longBio}
      />

      <PortfolioSection
        id="skills"
        copy={dictionary.sections.skills}
        flushBottom
      >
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

      <PortfolioSection id="experience" copy={dictionary.sections.experience}>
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

      <PortfolioSection id="education" copy={dictionary.sections.education}>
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

      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-[96rem] flex-wrap items-center justify-between gap-4 px-5 py-8 text-xs text-muted-foreground sm:px-8 lg:px-12">
          <Link href={`/${locale}#hero`} aria-label={identity.brandName}><BrandLogo brand={brandOf(identity)} /></Link>
          <div className="flex items-center gap-4">
            <Link
              href={`/${locale}/cv`}
              className="inline-flex items-center gap-1.5 font-medium text-foreground hover:underline"
            >
              <FileTextIcon className="size-3.5" aria-hidden="true" />
              {dictionary.home.viewCv}
            </Link>
            <span className="font-mono">{new Date().getFullYear()}</span>
          </div>
        </div>
      </footer>
    </>
  );
}
