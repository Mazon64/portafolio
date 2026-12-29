import type { MetadataRoute } from "next";

import { getSiteUrl } from "@/config/env";

// The API is not content, except for the images the public pages show. The panel and the
// private CV links are left out of search results by their own `noindex`: blocking them
// here would keep search engines from reading it.
export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/api/site-media/", "/api/project-media/"],
      disallow: "/api/",
    },
    ...(siteUrl && { sitemap: new URL("/sitemap.xml", siteUrl).href }),
  };
}
