// Credential detection only (no database, no SDKs), safe to import from env helpers.
export const aiProviders = ["gemini", "anthropic", "openai", "openai-compatible"] as const;
export type AiProvider = (typeof aiProviders)[number];

const env = (name: string) => process.env[name]?.trim() || undefined;

export function geminiConfigured() {
  return Boolean(env("GEMINI_API_KEYS")?.split(/[,\r\n]+/).some((value) => value.trim()));
}

export function providerConfigured(provider: AiProvider): boolean {
  switch (provider) {
    case "gemini":
      return geminiConfigured();
    case "anthropic":
      return Boolean(env("ANTHROPIC_API_KEY"));
    case "openai":
      return Boolean(env("OPENAI_API_KEY") && env("OPENAI_MODEL"));
    case "openai-compatible":
      return Boolean(env("OPENAI_COMPATIBLE_BASE_URL") && env("OPENAI_COMPATIBLE_MODEL"));
  }
}

export function configuredProviders(): AiProvider[] {
  return aiProviders.filter(providerConfigured);
}

export function anyAiProviderConfigured() {
  return configuredProviders().length > 0;
}

// Names of the variables each provider needs; shown in Settings, never their values.
export const providerVariables: Record<AiProvider, string[]> = {
  gemini: ["GEMINI_API_KEYS"],
  anthropic: ["ANTHROPIC_API_KEY"],
  openai: ["OPENAI_API_KEY", "OPENAI_MODEL"],
  "openai-compatible": ["OPENAI_COMPATIBLE_BASE_URL", "OPENAI_COMPATIBLE_MODEL"],
};
