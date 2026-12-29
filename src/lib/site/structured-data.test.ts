import { describe, expect, it } from "vitest";

import type { SiteIdentity } from "@/lib/site/identity";
import { buildStructuredData, serializeStructuredData } from "@/lib/site/structured-data";

const identity: SiteIdentity = {
  brandName: "Ana López", initials: "AL", fullName: "Ana María López García", title: "Ingeniera", email: "ana@example.com",
  logo: null, photo: { url: "/api/site-media/photo", width: 800, height: 1000 }, hero: null, showPhotoInHero: true,
  heroEyebrow: "", heroHeading: "", metaTitle: "Ana López | Ingeniera", metaDescription: "Backend e IA", cvLanguages: [],
  siteUrl: "https://example.com", domain: "example.com",
};
const link = (url: string, iconKey: string | null = null) => ({ slug: url, label: "", detail: null, url, iconKey });
const portfolio = {
  profile: {
    fullName: "Ana María López García", email: "ana@example.com", title: "Ingeniera", longBio: "Biografía", contactText: "",
    socialLinks: [link("https://github.com/ana"), link("https://github.com/ana"), link("https://wa.me/5210000000000"), link("https://discord.gg/abc"), link("https://example.com/es", "github"), link("mailto:ana@example.com", "github")],
  },
  education: [
    { slug: "a", institution: "Universidad A", degree: "", startDate: "2015-01-01", endDate: "2019-01-01" },
    { slug: "b", institution: "Universidad B", degree: "", startDate: "2025-01-01", endDate: null },
    { slug: "c", institution: "Universidad C", degree: "", startDate: "2025-01-01", endDate: "2028-01-01" },
  ],
  skillCategories: [{ slug: "s", presentation: "badges" as const, title: "", description: "", skills: [{ slug: "n", iconKey: null, name: "Node.js" }, { slug: "n2", iconKey: null, name: "Node.js" }] }],
};
const now = new Date("2026-12-29T00:00:00Z");
const personOf = (value = identity) => buildStructuredData("es", value, portfolio, now)!["@graph"][1] as unknown as { url: string; mainEntity: Record<string, unknown> };

describe("structured data", () => {
  it("describes the owner of the page", () => {
    const page = personOf();
    expect(page.url).toBe("https://example.com/es");
    expect(page.mainEntity).toMatchObject({ "@type": "Person", name: "Ana María López García", alternateName: "Ana López", jobTitle: "Ingeniera", image: "https://example.com/api/site-media/photo", knowsAbout: ["Node.js"] });
  });

  it("only links profiles that identify the person", () => {
    expect(personOf().mainEntity.sameAs).toEqual(["https://github.com/ana"]);
  });

  it("does not list studies in progress as completed", () => {
    expect(personOf().mainEntity.alumniOf).toEqual([{ "@type": "EducationalOrganization", name: "Universidad A" }]);
  });

  it("leaves out the email and a photo hidden from the cover", () => {
    const data = JSON.stringify(personOf({ ...identity, showPhotoInHero: false }));
    expect(data).not.toContain("ana@example.com");
    expect(data).not.toContain("site-media");
  });

  it("is omitted without a public address", () => {
    expect(buildStructuredData("es", { ...identity, siteUrl: null }, portfolio, now)).toBeNull();
  });

  it("cannot close the script element", () => {
    const text = serializeStructuredData({ name: "</script><script>alert(1)</script>" });
    expect(text).not.toContain("<");
    expect(JSON.parse(text)).toEqual({ name: "</script><script>alert(1)</script>" });
  });
});
