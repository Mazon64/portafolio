import "server-only";

import { integrationKey, isCmsWriteEnabled } from "@/config/env";
import { decryptSecret, encryptSecret } from "@/lib/security/secrets";
import { getPrisma } from "@/lib/prisma";

import { isSecretField, isPlatformKey, platformFields, platformKeys, validFieldValue, type PlatformFlag, type PlatformKey } from "./registry";

export * from "./registry";

type Stored = { values: Map<PlatformKey, string>; unreadable: Set<PlatformKey> };
const TTL_MS = 30_000;
const IMPORT_MARKER = "PLATFORM_ENV_IMPORTED";
const globalForSettings = globalThis as unknown as {
  platformSettings?: { expires: number; load: Promise<Stored> };
  platformImport?: Promise<void>;
};

const empty = (): Stored => ({ values: new Map(), unreadable: new Set() });

function readable(row: { value: string; secret: boolean }) {
  if (!row.secret) return true;
  try {
    decryptSecret(row.value);
    return true;
  } catch {
    return false;
  }
}

// Older releases read these settings from hosting variables. A production deployment
// copies the ones still set into the panel once per database (keeping any readable
// value already saved there), records a marker, and never reads them again.
async function importLegacyVariables() {
  const vercel = process.env.VERCEL_ENV?.trim();
  const production = vercel ? vercel === "production" : process.env.NODE_ENV === "production";
  const legacy = platformKeys.filter((key) => process.env[key]?.trim());
  if (!production || !legacy.length || !isCmsWriteEnabled() || !integrationKey()) return;
  const prisma = getPrisma();
  const rows = await prisma.platformSetting.findMany({ select: { key: true, value: true, secret: true } });
  if (rows.some((row) => row.key === IMPORT_MARKER)) return;
  const kept = new Set(rows.filter(readable).map((row) => row.key));
  const imports = legacy.flatMap((key) => {
    const value = process.env[key]!.trim();
    // A switch only matters when it was on; anything else already means off.
    if (kept.has(key) || (platformFields[key].format === "flag" && value !== "true") || !validFieldValue(key, value)) return [];
    const secret = isSecretField(key);
    return [{ key, secret, value: secret ? encryptSecret(value) : value }];
  });
  await prisma.$transaction([
    ...imports.map((row) => prisma.platformSetting.upsert({ where: { key: row.key }, create: row, update: { value: row.value, secret: row.secret } })),
    // Unique key: when two instances race, the second transaction fails and changes nothing.
    prisma.platformSetting.create({ data: { key: IMPORT_MARKER, value: new Date().toISOString(), secret: false } }),
  ]);
}

function ensureImported(): Promise<void> {
  globalForSettings.platformImport ??= importLegacyVariables().catch((error) => {
    globalForSettings.platformImport = undefined;
    console.error("Platform settings import failed", error instanceof Error ? error.name : "unknown");
  });
  return globalForSettings.platformImport;
}

async function loadStored(): Promise<Stored> {
  // Preview shares the production database but must never use its credentials or
  // switches; it also lacks the production key, so it could not decrypt them.
  if (process.env.VERCEL_ENV?.trim() === "preview") return empty();
  await ensureImported();
  try {
    const rows = await getPrisma().platformSetting.findMany({ select: { key: true, value: true, secret: true } });
    const stored = empty();
    for (const row of rows) {
      if (!isPlatformKey(row.key)) continue;
      try {
        stored.values.set(row.key, row.secret ? decryptSecret(row.value) : row.value);
      } catch {
        // Saved with another key (AUTH_SECRET rotated): Settings asks to enter it again.
        stored.unreadable.add(row.key);
      }
    }
    return stored;
  } catch {
    // Missing table (migration pending), no database in tests, or a transient error:
    // every module stays off until the settings can be read.
    return empty();
  }
}

// Short per-instance cache: one query per 30 s instead of one per check. Saving from
// Settings clears it in that instance; other instances pick the change up on expiry.
function stored(): Promise<Stored> {
  const now = Date.now();
  const cached = globalForSettings.platformSettings;
  if (cached && cached.expires > now) return cached.load;
  const load = loadStored();
  globalForSettings.platformSettings = { expires: now + TTL_MS, load };
  return load;
}

export function clearPlatformSettingsCache() {
  globalForSettings.platformSettings = undefined;
  globalForSettings.platformImport = undefined;
}

export async function platformValue(key: PlatformKey): Promise<string | undefined> {
  return (await stored()).values.get(key);
}

export async function platformValues<const K extends PlatformKey>(keys: readonly K[]): Promise<Record<K, string | undefined>> {
  const { values } = await stored();
  return Object.fromEntries(keys.map((key) => [key, values.get(key)])) as Record<K, string | undefined>;
}

export async function platformFlag(key: PlatformFlag): Promise<boolean> {
  return (await platformValue(key)) === "true";
}

export type PlatformFieldState = { key: PlatformKey; configured: boolean; secret: boolean; value: string | null; unreadable: boolean };

// What Settings may show: whether each field is configured, and non-secret values only.
export async function describePlatformFields(keys: readonly PlatformKey[]): Promise<PlatformFieldState[]> {
  const current = await loadStored();
  return keys.map((key) => {
    const secret = isSecretField(key);
    const saved = current.values.get(key);
    return { key, configured: saved !== undefined, secret, value: secret || saved === undefined ? null : saved, unreadable: current.unreadable.has(key) };
  });
}

export class PlatformSettingsUnavailableError extends Error {}
export class PlatformValueError extends Error {
  constructor(readonly key: PlatformKey) {
    super(`Invalid value for ${key}`);
  }
}

// set: value to store (validated, secrets encrypted); remove: clear the field.
export async function savePlatformSettings(changes: { set: Partial<Record<PlatformKey, string>>; remove: PlatformKey[] }) {
  const entries = Object.entries(changes.set) as Array<[PlatformKey, string]>;
  for (const [key, value] of entries) if (!validFieldValue(key, value)) throw new PlatformValueError(key);
  const sealed = entries.map(([key, value]) => {
    const secret = isSecretField(key);
    return { key, secret, value: secret ? encryptSecret(value) : value };
  });
  try {
    await getPrisma().$transaction([
      ...sealed.map((row) => getPrisma().platformSetting.upsert({ where: { key: row.key }, create: row, update: { value: row.value, secret: row.secret } })),
      ...(changes.remove.length ? [getPrisma().platformSetting.deleteMany({ where: { key: { in: changes.remove } } })] : []),
    ]);
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && (error.code === "P2021" || error.code === "P2022")) {
      throw new PlatformSettingsUnavailableError();
    }
    throw error;
  } finally {
    clearPlatformSettingsCache();
  }
}
