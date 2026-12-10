import type { Dictionary } from "../../i18n/dictionaries";
import type { Locale } from "../../i18n/config";
import type { PortfolioDto } from "../../data/portfolio.types";
import type { CvLanguage } from "../../lib/site/identity";
import { formatDateRange } from "../../lib/format-date-range";
import { DocumentPaper, DocumentSection } from "../documents/document-paper";
import { disclosureLabels } from "@/i18n/project-disclosure";

type CvCopy = Dictionary["cv"];
export type CvSite = { url: string | null; domain: string | null; languages: CvLanguage[] };

export function CvDocument({
  portfolio,
  locale,
  copy,
  site,
}: {
  portfolio: PortfolioDto;
  locale: Locale;
  copy: CvCopy;
  site: CvSite;
}) {
  const { profile, experience, education, projects, skillCategories } =
    portfolio;

  return (
    <DocumentPaper className="cv-document">
      <header className="grid gap-8 border-b-2 border-neutral-950 pb-8 sm:grid-cols-[minmax(0,1.4fr)_minmax(13rem,0.6fr)] sm:items-end">
        <div>
          <p className="font-mono text-[0.68rem] font-semibold tracking-[0.18em] text-neutral-600 uppercase">
            {copy.eyebrow}
          </p>
          <h1 className="mt-4 max-w-xl text-4xl leading-none font-semibold tracking-[-0.055em] sm:text-5xl">
            {profile.fullName}
          </h1>
          <p className="mt-4 text-lg font-medium text-neutral-700">
            {profile.title}
          </p>
        </div>

        <address className="space-y-2 text-sm leading-5 not-italic sm:text-right">
          {profile.email && (
            <p>
              <a href={`mailto:${profile.email}`} className="cv-link">
                {profile.email}
              </a>
            </p>
          )}
          {site.url && site.domain && (
            <p>
              <a href={site.url} className="cv-link">
                <span className="sr-only">{copy.website}: </span>
                {site.domain}
              </a>
            </p>
          )}
          {profile.socialLinks.map((link) => (
            <p key={link.slug}>
              <a
                href={link.url}
                target="_blank"
                rel="noreferrer"
                className="cv-link"
                aria-label={`${link.label}: ${link.detail ?? link.url}. ${copy.newTab}`}
              >
                {link.label}
                {link.detail ? ` · ${link.detail}` : ""}
              </a>
            </p>
          ))}
        </address>
      </header>

      <div className="cv-columns mt-9 grid gap-9 md:grid-cols-[minmax(0,1.5fr)_minmax(12rem,0.6fr)]">
        <div className="space-y-9">
          <DocumentSection title={copy.summary}>
            <div className="space-y-3 text-[0.92rem] leading-6 text-neutral-800">
              {profile.longBio.split(/\n+/).map((paragraph, index) => (
                <p key={`summary-${index}`}>{paragraph}</p>
              ))}
            </div>
          </DocumentSection>

          {experience.length > 0 && (
            <DocumentSection title={copy.experience}>
              <ol className="space-y-6">
                {experience.map((item) => (
                  <li key={item.slug} className="cv-entry">
                    <div className="cv-entry-heading flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-5">
                      <h3 className="text-base font-semibold tracking-[-0.02em]">
                        {item.role}
                      </h3>
                      <p className="shrink-0 font-mono text-[0.66rem] tracking-[0.04em] text-neutral-600 uppercase">
                        {formatDateRange(item.startDate, item.endDate, locale)}
                      </p>
                    </div>
                    <p className="mt-1 text-sm font-medium text-neutral-700">
                      {item.company}
                    </p>
                    <div className="mt-3 space-y-2 text-[0.86rem] leading-5.5 text-neutral-800">
                      {item.description.split(/\n+/).map((paragraph, index) => (
                        <p key={`${item.slug}-description-${index}`}>
                          {paragraph}
                        </p>
                      ))}
                    </div>
                  </li>
                ))}
              </ol>
            </DocumentSection>
          )}

          {projects.length > 0 && (
            <DocumentSection title={copy.projects}>
              <ol className="space-y-6">
                {projects.map((project) => (
                  <li key={project.slug} className="cv-entry">
                    <div className="cv-entry-heading">
                      <h3 className="text-base font-semibold tracking-[-0.02em]">
                        {project.name}
                      </h3>
                    </div>
                    <p className="mt-2 text-[0.86rem] leading-5.5 text-neutral-800">
                      {project.summary}
                    </p>
                    {project.participation && <p className="mt-2 text-sm font-semibold">{[project.participation.relationship !== "UNSPECIFIED" ? disclosureLabels[locale][project.participation.relationship] : "", project.participation.role, project.participation.period, project.participation.status !== "UNSPECIFIED" ? disclosureLabels[locale][project.participation.status] : ""].filter(Boolean).join(" · ")}</p>}
                    {project.participation?.contribution && <p className="mt-2 whitespace-pre-line text-[0.86rem] leading-5.5 text-neutral-800">{project.participation.contribution}</p>}
                    {project.techStack.length > 0 && (
                      <p className="mt-2 font-mono text-[0.66rem] leading-5 tracking-[0.04em] text-neutral-600 uppercase">
                        {project.techStack.join(" · ")}
                      </p>
                    )}
                    {(project.repositoryUrl || project.demoUrl) && (
                      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium">
                        {project.repositoryUrl && (
                          <a href={project.repositoryUrl} target="_blank" rel="noreferrer" className="cv-link">
                            {copy.repository}
                          </a>
                        )}
                        {project.demoUrl && (
                          <a href={project.demoUrl} target="_blank" rel="noreferrer" className="cv-link">
                            {copy.prototype}
                          </a>
                        )}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </DocumentSection>
          )}

          {education.length > 0 && (
            <DocumentSection title={copy.education}>
              <ol className="space-y-5">
                {education.map((item) => (
                  <li key={item.slug} className="cv-entry">
                    <div className="cv-entry-heading flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-5">
                      <h3 className="text-sm leading-5 font-semibold">
                        {item.degree}
                      </h3>
                      <p className="shrink-0 font-mono text-[0.65rem] leading-4 tracking-[0.04em] text-neutral-600 uppercase">
                        {formatDateRange(item.startDate, item.endDate, locale)}
                      </p>
                    </div>
                    <p className="mt-1 text-[0.8rem] leading-5 text-neutral-700">
                      {item.institution}
                    </p>
                  </li>
                ))}
              </ol>
            </DocumentSection>
          )}
        </div>

        <aside className="space-y-9 border-neutral-300 md:border-l md:pl-8">
          {skillCategories.length > 0 && (
            <DocumentSection title={copy.skills}>
              <div className="space-y-5">
                {skillCategories.map((category) => (
                  <div key={category.slug} className="cv-compact-entry">
                    <h3 className="text-sm font-semibold">
                      {category.title}
                    </h3>
                    <p className="mt-2 text-[0.8rem] leading-5 text-neutral-800">
                      {category.skills.map((skill) => skill.name).join(" · ")}
                    </p>
                  </div>
                ))}
              </div>
            </DocumentSection>
          )}

          {site.languages.length > 0 && (
            <DocumentSection title={copy.languages}>
              <dl className="space-y-3">
                {site.languages.map((language) => (
                  <div key={language.name} className="cv-compact-entry">
                    <dt className="text-sm font-semibold">{language.name}</dt>
                    <dd className="mt-1 text-[0.8rem] leading-5 text-neutral-700">
                      {language.proficiency}
                    </dd>
                  </div>
                ))}
              </dl>
            </DocumentSection>
          )}
        </aside>
      </div>
    </DocumentPaper>
  );
}
