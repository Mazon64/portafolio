import { hkdfSync } from "node:crypto";

// Public address of the site. On Vercel it is the project's production domain, so a
// fork needs no variable; elsewhere SITE_URL declares it.
export function getSiteUrl(): URL | undefined {
  const value = process.env.SITE_URL?.trim();

  if (value) {
    try {
      return new URL(value);
    } catch {
      throw new Error("SITE_URL must be an absolute URL");
    }
  }

  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  return production ? new URL(`https://${production}`) : undefined;
}

// Canonical origin for the admin and sign-in routes. Production defaults to the site
// address; Preview and local development keep whatever host they were reached on.
export function getNextAuthUrl(): URL | undefined {
  const value = process.env.NEXTAUTH_URL?.trim();
  const vercelEnvironment = process.env.VERCEL_ENV?.trim();
  const site = getSiteUrl();

  if (!value) return vercelEnvironment === "production" && site ? new URL(site.origin) : undefined;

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

  if (vercelEnvironment === "production" && site && url.origin !== site.origin) {
    throw new Error(`NEXTAUTH_URL must be ${site.origin} on production`);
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

// Production deployments can save changes; Preview never can, whatever the shared
// database or a variable says. Local development opts in with CMS_WRITES_ENABLED=true,
// and CMS_WRITES_ENABLED=false turns any deployment read-only.
export function isCmsWriteEnabled(): boolean {
  const vercelEnvironment = process.env.VERCEL_ENV?.trim();
  if (vercelEnvironment && vercelEnvironment !== "production") return false;

  const flag = process.env.CMS_WRITES_ENABLED?.trim();
  if (flag) return flag === "true";
  return vercelEnvironment === "production" || process.env.NODE_ENV === "production";
}

// 32-byte key that encrypts secrets stored in the database (Gmail tokens, service
// credentials saved from Settings), derived from AUTH_SECRET. That secret differs per
// environment, so a Preview deployment can never decrypt what Production stored.
export function integrationKey(): Buffer | null {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret || secret.length < 16) return null;
  return Buffer.from(hkdfSync("sha256", secret, "portafolio", "integration-secrets-v1", 32));
}
