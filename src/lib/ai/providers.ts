import "server-only";

import { platformValues } from "@/lib/platform/settings";

// Credential detection only (no SDKs). Keys come from Settings or their variables.
export const aiProviders = ["gemini", "anthropic", "openai", "openai-compatible"] as const;
export type AiProvider = (typeof aiProviders)[number];

export const aiCredentialKeys = [
  "GEMINI_API_KEYS", "GEMINI_MODEL", "GEMINI_DIGEST_MODEL",
  "ANTHROPIC_API_KEY", "ANTHROPIC_MODEL",
  "OPENAI_API_KEY", "OPENAI_MODEL",
  "OPENAI_COMPATIBLE_BASE_URL", "OPENAI_COMPATIBLE_API_KEY", "OPENAI_COMPATIBLE_MODEL",
] as const;
export type AiCredentials = Record<(typeof aiCredentialKeys)[number], string | undefined>;

export function aiCredentials(): Promise<AiCredentials> {
  return platformValues(aiCredentialKeys);
}

export function geminiKeyList(value: string | undefined): string[] {
  return (value ?? "")
    .split(/[,\r\n]+/)
    .map((key) => key.trim())
    .filter((key, index, keys) => key && keys.indexOf(key) === index);
}

export function providerReady(provider: AiProvider, values: AiCredentials): boolean {
  switch (provider) {
    case "gemini":
      return geminiKeyList(values.GEMINI_API_KEYS).length > 0;
    case "anthropic":
      return Boolean(values.ANTHROPIC_API_KEY);
    case "openai":
      return Boolean(values.OPENAI_API_KEY && values.OPENAI_MODEL);
    case "openai-compatible":
      return Boolean(values.OPENAI_COMPATIBLE_BASE_URL && values.OPENAI_COMPATIBLE_MODEL);
  }
}

export async function providerConfigured(provider: AiProvider): Promise<boolean> {
  return providerReady(provider, await aiCredentials());
}

export async function geminiConfigured(): Promise<boolean> {
  return providerConfigured("gemini");
}

export async function configuredProviders(): Promise<AiProvider[]> {
  const values = await aiCredentials();
  return aiProviders.filter((provider) => providerReady(provider, values));
}

export async function anyAiProviderConfigured(): Promise<boolean> {
  return (await configuredProviders()).length > 0;
}

// Settings each provider needs; shown by name, never by value.
export const providerVariables: Record<AiProvider, string[]> = {
  gemini: ["GEMINI_API_KEYS"],
  anthropic: ["ANTHROPIC_API_KEY"],
  openai: ["OPENAI_API_KEY", "OPENAI_MODEL"],
  "openai-compatible": ["OPENAI_COMPATIBLE_BASE_URL", "OPENAI_COMPATIBLE_MODEL"],
};
