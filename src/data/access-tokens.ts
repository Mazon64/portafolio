import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/prisma";
import { createSecretToken, hashSecretToken } from "@/lib/security/secrets";

// Personal access tokens for the MCP endpoint. Shown once, stored as hashes.
export const tokenPrefix = "pfm_";

export type AccessTokenData = { id: string; name: string; createdAt: string; expiresAt: string | null; revokedAt: string | null; lastUsedAt: string | null };

export async function listAccessTokens(): Promise<AccessTokenData[] | null> {
  try {
    const rows = await getPrisma().accessToken.findMany({ orderBy: { createdAt: "desc" }, take: 50 });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      createdAt: row.createdAt.toISOString(),
      expiresAt: row.expiresAt?.toISOString() ?? null,
      revokedAt: row.revokedAt?.toISOString() ?? null,
      lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    }));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2021") return null;
    throw error;
  }
}

export async function createAccessToken(name: string, expiresInDays: number | null) {
  const { token, hash } = createSecretToken(tokenPrefix);
  await getPrisma().accessToken.create({
    data: { name, tokenHash: hash, expiresAt: expiresInDays ? new Date(Date.now() + expiresInDays * 86_400_000) : null },
  });
  return token;
}

export async function revokeAccessToken(id: string) {
  await getPrisma().accessToken.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date() } });
}

export async function verifyAccessToken(token: string): Promise<{ id: string } | null> {
  if (!token.startsWith(tokenPrefix) || token.length > 100) return null;
  const row = await getPrisma().accessToken.findUnique({ where: { tokenHash: hashSecretToken(token) }, select: { id: true, expiresAt: true, revokedAt: true, lastUsedAt: true } });
  if (!row || row.revokedAt || (row.expiresAt && row.expiresAt.getTime() <= Date.now())) return null;
  // Recording every call would turn reads into writes; once a minute is enough.
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000) {
    await getPrisma().accessToken.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } }).catch(() => undefined);
  }
  return { id: row.id };
}
