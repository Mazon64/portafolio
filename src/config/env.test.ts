import { afterEach, describe, expect, it, vi } from "vitest";

import {
  getNextAuthUrl,
  getSiteUrl,
  integrationKey,
  isCmsWriteEnabled,
} from "./env";

afterEach(() => vi.unstubAllEnvs());

describe("CMS write environment", () => {
  it("allows explicitly enabled local and Production writes", () => {
    vi.stubEnv("CMS_WRITES_ENABLED", "true");
    vi.stubEnv("VERCEL_ENV", "");
    expect(isCmsWriteEnabled()).toBe(true);
    vi.stubEnv("VERCEL_ENV", "production");
    expect(isCmsWriteEnabled()).toBe(true);
  });

  it("keeps Preview read-only even when the flag is misconfigured", () => {
    vi.stubEnv("CMS_WRITES_ENABLED", "true");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(isCmsWriteEnabled()).toBe(false);
  });

  it("writes by default in production, and local development opts in", () => {
    vi.stubEnv("CMS_WRITES_ENABLED", "");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(isCmsWriteEnabled()).toBe(true);
    vi.stubEnv("CMS_WRITES_ENABLED", "false");
    expect(isCmsWriteEnabled()).toBe(false);
    vi.stubEnv("CMS_WRITES_ENABLED", "");
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("NODE_ENV", "development");
    expect(isCmsWriteEnabled()).toBe(false);
    vi.stubEnv("NODE_ENV", "production");
    expect(isCmsWriteEnabled()).toBe(true);
  });

  it("derives a per-environment encryption key from AUTH_SECRET", () => {
    vi.stubEnv("AUTH_SECRET", "production-auth-secret");
    const production = integrationKey();
    vi.stubEnv("AUTH_SECRET", "preview-auth-secret-x");
    expect(integrationKey()?.length).toBe(32);
    expect(integrationKey()?.equals(production!)).toBe(false);
    vi.stubEnv("AUTH_SECRET", "");
    expect(integrationKey()).toBeNull();
  });
});

describe("site address", () => {
  it("uses SITE_URL, or the Vercel production domain when it is not set", () => {
    vi.stubEnv("SITE_URL", "https://portfolio.example");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "fork.vercel.app");
    expect(getSiteUrl()?.origin).toBe("https://portfolio.example");
    vi.stubEnv("SITE_URL", "");
    expect(getSiteUrl()?.origin).toBe("https://fork.vercel.app");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
    expect(getSiteUrl()).toBeUndefined();
  });
});

describe("NextAuth URL environment", () => {
  it("allows HTTP only for local development", () => {
    vi.stubEnv("NEXTAUTH_URL", "http://localhost:3000");
    vi.stubEnv("VERCEL_ENV", "");

    expect(getNextAuthUrl()?.origin).toBe("http://localhost:3000");

    vi.stubEnv("NEXTAUTH_URL", "http://example.com");
    expect(() => getNextAuthUrl()).toThrow("must use HTTPS outside localhost");
  });

  it("rejects credentials, paths, query strings, and fragments", () => {
    vi.stubEnv("VERCEL_ENV", "");

    for (const value of [
      "https://user:secret@example.com",
      "https://example.com/auth",
      "https://example.com?source=test",
      "https://example.com#auth",
    ]) {
      vi.stubEnv("NEXTAUTH_URL", value);
      expect(() => getNextAuthUrl()).toThrow("must contain only an origin");
    }
  });

  it("keeps an explicit production URL on the site address", () => {
    vi.stubEnv("SITE_URL", "https://portfolio.example");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("NEXTAUTH_URL", "https://preview.portfolio.example");
    expect(() => getNextAuthUrl()).toThrow("must be https://portfolio.example");
    vi.stubEnv("NEXTAUTH_URL", "https://portfolio.example");
    expect(getNextAuthUrl()?.origin).toBe("https://portfolio.example");
  });

  it("defaults to the site address in production and to the request host elsewhere", () => {
    vi.stubEnv("NEXTAUTH_URL", "");
    vi.stubEnv("SITE_URL", "");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "portfolio.example");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(getNextAuthUrl()?.origin).toBe("https://portfolio.example");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(getNextAuthUrl()).toBeUndefined();
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("NEXTAUTH_URL", "https://fork-preview.example");
    expect(getNextAuthUrl()?.origin).toBe("https://fork-preview.example");
  });
});
