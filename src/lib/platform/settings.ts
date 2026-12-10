import "server-only";

import { decryptSecret, encryptSecret } from "@/lib/security/secrets";
import { getPrisma } from "@/lib/prisma";

import { isSecretField, isPlatformKey, validFieldValue, type PlatformFlag, type PlatformKey } from "./registry";

export * from "./registry";

type Stored = { values: Map<PlatformKey, string>; unreadable: Set<PlatformKey> };
const TTL_MS = 30_000;
const globalForSettings = globalThis as unknown as { platformSettings?: { expires: number; load: Promise<Stored> } };

const empty = (): Stored => ({ values: new Map(), unreadable: new Set() });
const env = (key: string) => process.env[key]?.trim() || undefined;

async function loadStored(): Promise<Stored> {
  // Preview shares the production database but must never use its credentials or
  // switches; it also lacks the production key, so it could not decrypt them.
  if (process.env.VERCEL_ENV?.trim() === "preview") return empty();
  try {
    const rows = await getPrisma().platformSetting.findMany({ select: { key: true, value: true, secret: true } });
    const stored = empty();
    for (const row of rows) {
      if (!isPlatformKey(row.key)) continue;
      try {
        stored.values.set(row.key, row.secret ? decryptSecret(row.value) : row.value);
      } catch {
        // Saved with another key (AUTH_SECRET rotated): fall back and ask to re-enter it.
        stored.unreadable.add(row.key);
      }
    }
    return stored;
  } catch {
    // Missing table (migration pending), no database in tests, or a transient error:
    // environment variables keep working.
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
}

// Saved value first, then the historical environment variable.
export async function platformValue(key: PlatformKey): Promise<string | undefined> {
  return (await stored()).values.get(key) ?? env(key);
}

export async function platformValues<const K extends PlatformKey>(keys: readonly K[]): Promise<Record<K, string | undefined>> {
  const { values } = await stored();
  return Object.fromEntries(keys.map((key) => [key, values.get(key) ?? env(key)])) as Record<K, string | undefined>;
}

// An explicit choice in the panel (on or off) wins over the variable.
export async function platformFlag(key: PlatformFlag): Promise<boolean> {
  return (await platformValue(key)) === "true";
}

export type PlatformSource = "panel" | "env" | "none";
export type PlatformFieldState = { key: PlatformKey; source: PlatformSource; secret: boolean; value: string | null; unreadable: boolean };

// What Settings may show: the origin of every value, and non-secret values only.
export async function describePlatformFields(keys: readonly PlatformKey[]): Promise<PlatformFieldState[]> {
  const current = await loadStored();
  return keys.map((key) => {
    const secret = isSecretField(key);
    const saved = current.values.get(key);
    const source: PlatformSource = saved !== undefined ? "panel" : env(key) ? "env" : "none";
    const visible = source === "panel" ? saved! : source === "env" ? env(key)! : null;
    return { key, source, secret, value: secret ? null : visible, unreadable: current.unreadable.has(key) };
  });
}

export class PlatformSettingsUnavailableError extends Error {}
export class PlatformValueError extends Error {
  constructor(readonly key: PlatformKey) {
    super(`Invalid value for ${key}`);
  }
}

// set: value to store (validated, secrets encrypted); remove: back to the variable.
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
