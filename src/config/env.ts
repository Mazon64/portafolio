import { anyAiProviderConfigured } from "@/lib/ai/providers";

export function getSiteUrl(): URL | undefined {
  const value = process.env.SITE_URL?.trim();

  if (!value) return undefined;

  try {
    return new URL(value);
  } catch {
    throw new Error("SITE_URL must be an absolute URL");
  }
}

function originOf(value: string | undefined) {
  try {
    return value?.trim() ? new URL(value.trim()).origin : undefined;
  } catch {
    return undefined;
  }
}

export function getNextAuthUrl(): URL | undefined {
  const value = process.env.NEXTAUTH_URL?.trim();
  const vercelEnvironment = process.env.VERCEL_ENV?.trim();

  if (!value) {
    if (vercelEnvironment === "production" || vercelEnvironment === "preview") {
      throw new Error("NEXTAUTH_URL is required on Vercel");
    }
    return undefined;
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("NEXTAUTH_URL must be an absolute URL");
  }

  const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && isLoopback)) {
    throw new Error("NEXTAUTH_URL must use HTTPS outside localhost");
  }
  if (url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new Error("NEXTAUTH_URL must contain only an origin");
  }

  // Each deployment declares its own canonical origin, so forks need no code changes.
  const expectedVercelOrigin =
    vercelEnvironment === "production"
      ? originOf(process.env.SITE_URL)
      : vercelEnvironment === "preview"
        ? originOf(process.env.PREVIEW_SITE_URL)
        : undefined;
  if (expectedVercelOrigin && url.origin !== expectedVercelOrigin) {
    throw new Error(`NEXTAUTH_URL must be ${expectedVercelOrigin} on ${vercelEnvironment}`);
  }

  return new URL(url.origin);
}

export function getAdminGithubId(): string | undefined {
  const value = process.env.ADMIN_GITHUB_ID?.trim();

  if (!value) return undefined;

  if (!/^\d+$/.test(value)) {
    throw new Error("ADMIN_GITHUB_ID must be a numeric GitHub user ID");
  }

  return value;
}

export function isCmsWriteEnabled(): boolean {
  if (process.env.CMS_WRITES_ENABLED?.trim() !== "true") return false;

  const vercelEnvironment = process.env.VERCEL_ENV?.trim();
  return !vercelEnvironment || vercelEnvironment === "production";
}

// Job search: the admin module, the private CV links and the scheduled discovery.
// Writes, so it follows the CMS write switch (never in Preview).
export function isJobSearchEnabled(): boolean {
  return isCmsWriteEnabled() && process.env.JOB_SEARCH_ENABLED?.trim() === "true";
}

// Read-only Gmail connection for application follow-up.
export function isGmailSyncEnabled(): boolean {
  return (
    isJobSearchEnabled() &&
    process.env.GMAIL_SYNC_ENABLED?.trim() === "true" &&
    Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim() && integrationKey())
  );
}

// MCP endpoint for Claude Code, authenticated with personal access tokens.
export function isMcpEnabled(): boolean {
  return isJobSearchEnabled() && process.env.MCP_ENABLED?.trim() === "true";
}

// 32-byte key (base64 or hex) that encrypts stored integration tokens.
export function integrationKey(): Buffer | null {
  const value = process.env.INTEGRATIONS_ENCRYPTION_KEY?.trim();
  if (!value) return null;
  const key = /^[0-9a-f]{64}$/i.test(value) ? Buffer.from(value, "hex") : Buffer.from(value, "base64");
  return key.length === 32 ? key : null;
}

export function isDocumentGenerationEnabled(): boolean {
  return (
    isCmsWriteEnabled() &&
    process.env.DOCUMENT_GENERATION_ENABLED?.trim() === "true" &&
    anyAiProviderConfigured()
  );
}
