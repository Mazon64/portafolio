import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { jobPostingFromJsonLd } from "./jsonld";
import { prefilter, type SearchCriteria } from "./match";
import { jobDedupeKey, normalizeJobUrl, portalFromUrl } from "./normalize";
import { assertPublicHttpsUrl, isPrivateAddress, UnsafeUrlError } from "./safe-fetch";
import { decryptSecret, encryptSecret, createSecretToken, hashSecretToken } from "@/lib/security/secrets";
import { parseFeed } from "./sources";

describe("safe fetch guard", () => {
  it("rejects private, loopback and link-local addresses", () => {
    for (const address of ["10.0.0.1", "127.0.0.1", "169.254.169.254", "192.168.1.5", "172.16.0.1", "100.64.0.1", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"]) {
      expect(isPrivateAddress(address), address).toBe(true);
    }
    expect(isPrivateAddress("8.8.8.8")).toBe(false);
    expect(isPrivateAddress("2606:4700::1111")).toBe(false);
  });

  it("only accepts public HTTPS URLs", () => {
    expect(assertPublicHttpsUrl("https://boards.greenhouse.io/acme").hostname).toBe("boards.greenhouse.io");
    for (const url of ["http://example.com", "https://user:pass@example.com", "https://example.com:8443", "https://127.0.0.1/", "https://localhost/", "https://metadata.internal/", "https://intranet/"]) {
      expect(() => assertPublicHttpsUrl(url), url).toThrow(UnsafeUrlError);
    }
  });
});

describe("job URLs", () => {
  it("drops tracking parameters and canonicalizes LinkedIn postings", () => {
    expect(normalizeJobUrl("http://www.Example.com/jobs/1/?utm_source=x&b=2&a=1#apply")).toBe("https://example.com/jobs/1?a=1&b=2");
    expect(normalizeJobUrl("https://www.linkedin.com/jobs/view/senior-dev-at-acme-4012345678/?trk=abc")).toBe("https://linkedin.com/jobs/view/4012345678");
    expect(normalizeJobUrl("https://mx.linkedin.com/jobs/view/4012345678")).toBe("https://linkedin.com/jobs/view/4012345678");
    // A host that merely ends in the same letters is not LinkedIn.
    expect(normalizeJobUrl("https://evillinkedin.com/jobs/view/4012345678")).toBe("https://evillinkedin.com/jobs/view/4012345678");
    expect(normalizeJobUrl("javascript:alert(1)")).toBeNull();
  });

  it("derives the portal and deduplicates by URL or by text", () => {
    expect(portalFromUrl("https://mx.computrabajo.com/ofertas-de-trabajo/x")).toBe("computrabajo");
    expect(portalFromUrl("https://careers.acme.dev/jobs/1")).toBe("company");
    expect(jobDedupeKey({ url: "https://acme.dev/j/1?utm_medium=a", company: "A", title: "B", location: null }))
      .toBe(jobDedupeKey({ url: "https://www.acme.dev/j/1/", company: "Other", title: "Other", location: "X" }));
    expect(jobDedupeKey({ url: null, company: "Acmé", title: "Dev  Senior", location: "CDMX" }))
      .toBe(jobDedupeKey({ url: null, company: "acme", title: "dev senior", location: "cdmx" }));
  });
});

describe("JSON-LD job postings", () => {
  it("reads a JobPosting inside @graph", () => {
    const html = `<script type="application/ld+json">${JSON.stringify({
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "WebPage", name: "x" },
        {
          "@type": "JobPosting",
          title: "Frontend Engineer",
          description: "<p>Build <b>React</b> apps.</p>",
          hiringOrganization: { "@type": "Organization", name: "Acme" },
          jobLocationType: "TELECOMMUTE",
          datePosted: "2026-11-30",
          baseSalary: { currency: "USD", value: { minValue: 4000, maxValue: 6000, unitText: "MONTH" } },
        },
      ],
    })}</script>`;
    const posting = jobPostingFromJsonLd(html, "https://jobs.lever.co/acme/1");
    expect(posting).toMatchObject({ title: "Frontend Engineer", company: "Acme", workMode: "remote", portal: "lever", postedAt: "2026-11-30T00:00:00.000Z" });
    expect(posting?.description).toContain("Build React apps.");
  });

  it("ignores pages without a posting", () => {
    expect(jobPostingFromJsonLd("<html><body>hola</body></html>", "https://example.com")).toBeNull();
  });
});

describe("feeds", () => {
  it("parses RSS items with CDATA", () => {
    const rss = `<rss><channel><item><title><![CDATA[Backend Dev]]></title><link>https://acme.dev/j/2</link><description>&lt;p&gt;Node and Postgres&lt;/p&gt;</description><pubDate>Mon, 30 Nov 2026 10:00:00 GMT</pubDate></item></channel></rss>`;
    const [item] = parseFeed(rss, "Acme");
    expect(item).toMatchObject({ title: "Backend Dev", company: "Acme", url: "https://acme.dev/j/2" });
    expect(item?.description).toContain("Node and Postgres");
  });

  it("parses Atom and JSON Feed", () => {
    const atom = `<feed><entry><title>QA</title><link href="https://acme.dev/j/3"/><summary>Testing</summary></entry></feed>`;
    expect(parseFeed(atom, "Acme")[0]).toMatchObject({ title: "QA", url: "https://acme.dev/j/3" });
    const json = JSON.stringify({ items: [{ title: "Data", url: "https://acme.dev/j/4", content_text: "SQL" }, { title: "" }] });
    expect(parseFeed(json, "Acme")).toHaveLength(1);
  });
});

describe("prefilter", () => {
  const criteria: SearchCriteria = { roles: ["frontend"], keywords: ["react"], exclusions: ["php"], locations: ["México"], workMode: "hybrid", seniority: null, minSalary: null, currency: null, locale: "es" };
  const base = { title: "Frontend Developer", company: "Acme", description: "React and TypeScript", location: "Remote", workMode: "remote" as const };

  it("passes matching postings and reports hits", () => {
    expect(prefilter(base, criteria)).toMatchObject({ pass: true, hits: ["frontend", "react"] });
  });

  it("explains why a posting is screened out", () => {
    expect(prefilter({ ...base, title: "PHP Developer" }, criteria).reason).toBe("excluded");
    expect(prefilter({ ...base, workMode: "onsite", location: "Monterrey, Mexico" }, criteria).reason).toBe("work-mode");
    expect(prefilter({ ...base, workMode: "hybrid", location: "Madrid" }, criteria).reason).toBe("location");
    expect(prefilter({ ...base, title: "Designer", description: "Figma" }, criteria).reason).toBe("no-match");
  });
});

describe("secrets", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("stores bearer tokens only as hashes", () => {
    const { token, hash } = createSecretToken("pfm_");
    expect(token.startsWith("pfm_")).toBe(true);
    expect(hash).toBe(hashSecretToken(token));
    expect(hash).not.toContain(token);
  });

  it("encrypts integration secrets with authentication", () => {
    vi.stubEnv("INTEGRATIONS_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
    const sealed = encryptSecret("refresh-token");
    expect(sealed).not.toContain("refresh-token");
    expect(decryptSecret(sealed)).toBe("refresh-token");
    const parts = sealed.split(":");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(() => decryptSecret(parts.join(":"))).toThrow();
  });

  it("derives a per-environment key from AUTH_SECRET and refuses without one", () => {
    vi.stubEnv("INTEGRATIONS_ENCRYPTION_KEY", "");
    vi.stubEnv("AUTH_SECRET", "production-auth-secret-value");
    const sealed = encryptSecret("credential");
    expect(decryptSecret(sealed)).toBe("credential");
    vi.stubEnv("AUTH_SECRET", "preview-auth-secret-value");
    expect(() => decryptSecret(sealed)).toThrow();
    vi.stubEnv("AUTH_SECRET", "");
    expect(() => encryptSecret("x")).toThrow();
  });
});
