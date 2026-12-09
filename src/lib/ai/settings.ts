import "server-only";

import { z } from "zod";

import { getPrisma } from "@/lib/prisma";

import { aiProviders, configuredProviders, providerConfigured, type AiProvider } from "./providers";

export { aiProviders, anyAiProviderConfigured, configuredProviders, providerConfigured, providerVariables, type AiProvider } from "./providers";

// Tasks that can be routed to a provider from Settings → AI. Embeddings for the
// project RAG stay on Gemini because the vector column is tied to its dimensions.
export const aiTasks = ["documents", "projects"] as const;
export type AiTask = (typeof aiTasks)[number];

export const aiEfforts = ["low", "medium", "high", "xhigh", "max"] as const;
export type AiEffort = (typeof aiEfforts)[number];

const modelName = z.string().trim().regex(/^[\w.:/-]{1,120}$/);
export const taskSettingSchema = z.object({
  provider: z.enum(aiProviders),
  model: modelName.optional().or(z.literal("").transform(() => undefined)),
  effort: z.enum(aiEfforts).optional(),
});
export type TaskSetting = z.infer<typeof taskSettingSchema>;
export const aiTaskSettingsSchema = z.partialRecord(z.enum(aiTasks), taskSettingSchema);
export type AiTaskSettings = z.infer<typeof aiTaskSettingsSchema>;

const env = (name: string) => process.env[name]?.trim() || undefined;

export function defaultModel(provider: AiProvider): string {
  switch (provider) {
    case "gemini":
      return env("GEMINI_MODEL") ?? "gemini-3-flash-preview";
    case "anthropic":
      return env("ANTHROPIC_MODEL") ?? "claude-opus-5-5";
    case "openai":
      return env("OPENAI_MODEL") ?? "";
    case "openai-compatible":
      return env("OPENAI_COMPATIBLE_MODEL") ?? "";
  }
}

// Effort is a Claude control; the default keeps structured writing thorough but bounded.
export const defaultEffort: AiEffort = "medium";

export type ResolvedAiTask = { provider: AiProvider; model: string; effort: AiEffort };

export async function readAiTaskSettings(): Promise<AiTaskSettings> {
  try {
    const row = await getPrisma().aiSettings.findUnique({ where: { key: "main" }, select: { tasks: true } });
    const parsed = aiTaskSettingsSchema.safeParse(row?.tasks ?? {});
    return parsed.success ? parsed.data : {};
  } catch {
    // Missing table (migration pending) or unavailable database: use defaults.
    return {};
  }
}

// A saved choice whose credentials were removed falls back to the first configured
// provider, preferring Gemini to keep the historical behavior.
export function resolveTaskSetting(setting: TaskSetting | undefined): ResolvedAiTask | null {
  const provider = setting && providerConfigured(setting.provider) ? setting.provider : configuredProviders()[0];
  if (!provider) return null;
  const keepChoice = setting?.provider === provider;
  return {
    provider,
    model: (keepChoice && setting?.model) || defaultModel(provider),
    effort: (keepChoice && setting?.effort) || defaultEffort,
  };
}

export async function resolveAiTask(task: AiTask): Promise<ResolvedAiTask | null> {
  return resolveTaskSetting((await readAiTaskSettings())[task]);
}

// Stable identifier for caches and fingerprints that depend on the generating model.
// Gemini keeps the bare model name so existing snapshots and caches stay valid.
export function generationSignature(resolved: ResolvedAiTask | null) {
  if (!resolved) return "unconfigured";
  return resolved.provider === "gemini" ? resolved.model : `${resolved.provider}:${resolved.model}`;
}
