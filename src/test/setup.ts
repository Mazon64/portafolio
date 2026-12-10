import { vi } from "vitest";

// Unit tests describe saved Settings with vi.stubEnv: this double of the panel store
// reads process.env, so a stubbed name stands for a value saved in the panel. Tests of
// the store itself call vi.unmock("@/lib/platform/settings").
vi.mock("@/lib/platform/settings", async () => {
  const registry = await vi.importActual<typeof import("@/lib/platform/registry")>("@/lib/platform/registry");
  const read = (key: string) => process.env[key]?.trim() || undefined;
  return {
    ...registry,
    platformValue: async (key: string) => read(key),
    platformValues: async (keys: readonly string[]) => Object.fromEntries(keys.map((key) => [key, read(key)])),
    platformFlag: async (key: string) => read(key) === "true",
    describePlatformFields: async (keys: readonly string[]) =>
      keys.map((key) => {
        const secret = registry.isPlatformKey(key) && registry.isSecretField(key);
        const value = read(key);
        return { key, configured: value !== undefined, secret, value: secret ? null : value ?? null, unreadable: false };
      }),
    clearPlatformSettingsCache: () => undefined,
    savePlatformSettings: vi.fn(),
    PlatformSettingsUnavailableError: class PlatformSettingsUnavailableError extends Error {},
    PlatformValueError: class PlatformValueError extends Error {
      constructor(readonly key: string) {
        super(`Invalid value for ${key}`);
      }
    },
  };
});
