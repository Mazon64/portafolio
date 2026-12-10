import { afterEach, describe, expect, it, vi } from "vitest";

import {
  getNextAuthUrl,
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

  it("derives a per-environment encryption key from AUTH_SECRET", () => {
    vi.stubEnv("INTEGRATIONS_ENCRYPTION_KEY", "");
    vi.stubEnv("AUTH_SECRET", "production-auth-secret");
    const production = integrationKey();
    vi.stubEnv("AUTH_SECRET", "preview-auth-secret-x");
    expect(integrationKey()?.length).toBe(32);
    expect(integrationKey()?.equals(production!)).toBe(false);
    vi.stubEnv("INTEGRATIONS_ENCRYPTION_KEY", Buffer.alloc(32, 9).toString("base64"));
    expect(integrationKey()?.equals(Buffer.alloc(32, 9))).toBe(true);
    vi.stubEnv("INTEGRATIONS_ENCRYPTION_KEY", "");
    vi.stubEnv("AUTH_SECRET", "");
    expect(integrationKey()).toBeNull();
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

  it("requires the canonical origin for each Vercel environment", () => {
    vi.stubEnv("SITE_URL", "https://portfolio.example");
    vi.stubEnv("PREVIEW_SITE_URL", "https://preview.portfolio.example/");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("NEXTAUTH_URL", "https://preview.portfolio.example");
    expect(() => getNextAuthUrl()).toThrow("must be https://portfolio.example");
    vi.stubEnv("NEXTAUTH_URL", "https://portfolio.example");
    expect(getNextAuthUrl()?.origin).toBe("https://portfolio.example");

    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("NEXTAUTH_URL", "https://portfolio.example");
    expect(() => getNextAuthUrl()).toThrow("must be https://preview.portfolio.example");
    vi.stubEnv("NEXTAUTH_URL", "https://preview.portfolio.example");
    expect(getNextAuthUrl()?.origin).toBe("https://preview.portfolio.example");
  });

  it("accepts any origin on Vercel when the deployment does not declare one", () => {
    vi.stubEnv("SITE_URL", "");
    vi.stubEnv("PREVIEW_SITE_URL", "");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("NEXTAUTH_URL", "https://fork-preview.example");
    expect(getNextAuthUrl()?.origin).toBe("https://fork-preview.example");
  });

  it("requires an explicit URL on Vercel", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("NEXTAUTH_URL", "");

    expect(() => getNextAuthUrl()).toThrow("is required on Vercel");
  });
});
