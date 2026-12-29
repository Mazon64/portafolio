import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import robots from "./robots";
import sitemap from "./sitemap";

describe("search indexing", () => {
  beforeEach(() => {
    vi.stubEnv("SITE_URL", "https://portfolio.example");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("lists only the public pages, with both languages", () => {
    const entries = sitemap();
    expect(entries.map(({ url }) => url)).toEqual([
      "https://portfolio.example/es",
      "https://portfolio.example/en",
      "https://portfolio.example/es/cv",
      "https://portfolio.example/en/cv",
    ]);
    expect(entries[2].alternates?.languages).toEqual({
      es: "https://portfolio.example/es/cv",
      en: "https://portfolio.example/en/cv",
    });
  });

  it("closes the API but keeps the public images and the noindex pages readable", () => {
    const { rules, sitemap: location } = robots();
    expect(location).toBe("https://portfolio.example/sitemap.xml");
    expect(rules).toMatchObject({ disallow: "/api/", allow: expect.arrayContaining(["/api/site-media/", "/api/project-media/"]) });
  });

  it("announces no address when the site does not declare one", () => {
    vi.stubEnv("SITE_URL", "");
    expect(sitemap()).toEqual([]);
    expect(robots()).not.toHaveProperty("sitemap");
  });
});
