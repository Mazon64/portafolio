import type { PortfolioDto } from "@/data/portfolio.types";
import { locales, type Locale } from "@/i18n/config";
import type { SiteIdentity } from "@/lib/site/identity";
import { inferSocialIcon } from "@/lib/site/social";

type StructuredDataSource = Pick<PortfolioDto, "profile" | "education" | "skillCategories">;

// Only pages that identify the person: chat links, invitations and the site itself are
// not another profile of the owner.
function profileUrls(links: PortfolioDto["profile"]["socialLinks"], siteUrl: string) {
  const urls = links.flatMap((link) => {
    const icon = link.iconKey ?? inferSocialIcon(link.url);
    if (!icon || icon === "discord" || !URL.canParse(link.url)) return [];
    const url = new URL(link.url);
    return url.protocol === "https:" && url.origin !== siteUrl ? [url.href] : [];
  });
  return [...new Set(urls)];
}

// schema.org description of the home page, built only from content already visible on it.
// Needs absolute addresses, so there is none until the site has one.
export function buildStructuredData(locale: Locale, identity: SiteIdentity, portfolio: StructuredDataSource, now = new Date()) {
  const { siteUrl } = identity;
  if (!siteUrl) return null;
  const pageUrl = `${siteUrl}/${locale}`;
  const photo = identity.showPhotoInHero ? identity.photo : null;
  const sameAs = profileUrls(portfolio.profile.socialLinks, siteUrl);
  const knowsAbout = [...new Set(portfolio.skillCategories.flatMap((category) => category.skills.map((skill) => skill.name)))];
  const schools = [...new Set(portfolio.education.filter((item) => item.endDate && new Date(item.endDate) <= now).map((item) => item.institution))];
  const website = { "@type": "WebSite", "@id": `${siteUrl}/#website`, url: `${siteUrl}/`, name: identity.brandName, inLanguage: [...locales] };
  return {
    "@context": "https://schema.org",
    "@graph": [
      website,
      {
        "@type": "ProfilePage",
        "@id": `${pageUrl}#page`,
        url: pageUrl,
        name: identity.metaTitle,
        description: identity.metaDescription,
        inLanguage: locale,
        isPartOf: { "@id": website["@id"] },
        mainEntity: {
          "@type": "Person",
          "@id": `${siteUrl}/#person`,
          name: portfolio.profile.fullName,
          ...(identity.brandName !== portfolio.profile.fullName ? { alternateName: identity.brandName } : {}),
          ...(portfolio.profile.title ? { jobTitle: portfolio.profile.title } : {}),
          url: `${siteUrl}/`,
          ...(photo ? { image: new URL(photo.url, siteUrl).href } : {}),
          ...(sameAs.length ? { sameAs } : {}),
          ...(knowsAbout.length ? { knowsAbout } : {}),
          ...(schools.length ? { alumniOf: schools.map((name) => ({ "@type": "EducationalOrganization", name })) } : {}),
        },
      },
    ],
  };
}

// "<" is escaped so that no stored text can close the script element.
export function serializeStructuredData(data: object) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
