import { afterEach, describe, expect, it, vi } from "vitest";

import {
  getNextAuthUrl,
  isCmsWriteEnabled,
  isDocumentGenerationEnabled,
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

  it("requires writes, an explicit generation flag, and AI provider credentials", () => {
    vi.stubEnv("CMS_WRITES_ENABLED", "true");
    vi.stubEnv("DOCUMENT_GENERATION_ENABLED", "true");
    vi.stubEnv("GEMINI_API_KEYS", "secret-a, secret-b");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(isDocumentGenerationEnabled()).toBe(true);

    vi.stubEnv("VERCEL_ENV", "preview");
    expect(isDocumentGenerationEnabled()).toBe(false);
  });

  it("rejects an empty Gemini key pool", () => {
    vi.stubEnv("CMS_WRITES_ENABLED", "true");
    vi.stubEnv("DOCUMENT_GENERATION_ENABLED", "true");
    vi.stubEnv("GEMINI_API_KEYS", " ,\n");
    vi.stubEnv("VERCEL_ENV", "production");

    expect(isDocumentGenerationEnabled()).toBe(false);
  });

  it("accepts any configured AI provider, not only Gemini", () => {
    vi.stubEnv("CMS_WRITES_ENABLED", "true");
    vi.stubEnv("DOCUMENT_GENERATION_ENABLED", "true");
    vi.stubEnv("GEMINI_API_KEYS", "");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    expect(isDocumentGenerationEnabled()).toBe(true);

    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("OPENAI_COMPATIBLE_BASE_URL", "http://localhost:11434/v1");
    expect(isDocumentGenerationEnabled()).toBe(false);
    vi.stubEnv("OPENAI_COMPATIBLE_MODEL", "llama3.3");
    expect(isDocumentGenerationEnabled()).toBe(true);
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
