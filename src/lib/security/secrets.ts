import "server-only";

import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { integrationKey } from "@/config/env";

// Bearer secrets (private CV links, MCP access tokens) are shown once and stored
// only as SHA-256 hashes; a database leak does not reveal usable links or tokens.
export function createSecretToken(prefix = ""): { token: string; hash: string } {
  const token = `${prefix}${randomBytes(32).toString("base64url")}`;
  return { token, hash: hashSecretToken(token) };
}

export function hashSecretToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function sameHash(a: string, b: string): boolean {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && left.length > 0 && timingSafeEqual(left, right);
}

export class IntegrationKeyMissingError extends Error {
  constructor() {
    super("No encryption key: set AUTH_SECRET");
    this.name = "IntegrationKeyMissingError";
  }
}

function key(): Buffer {
  const value = integrationKey();
  if (!value) throw new IntegrationKeyMissingError();
  return value;
}

// The same purpose always yields the same token, so a retried operation can rebuild a
// link it already issued without storing the token itself.
export function derivedSecretToken(purpose: string): { token: string; hash: string } {
  const token = createHmac("sha256", key()).update(`derived-token:${purpose}`).digest("base64url");
  return { token, hash: hashSecretToken(token) };
}

// AES-256-GCM for refresh tokens and other integration secrets at rest.
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(":");
}

export function decryptSecret(sealed: string): string {
  const [version, iv, tag, data] = sealed.split(":");
  if (version !== "v1" || !iv || !tag || !data) throw new Error("Unsupported secret format");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}
