import "server-only";

import { z } from "zod";

import { getPrisma } from "@/lib/prisma";

import { aiCredentials, aiProviders, providerReady, type AiCredentials, type AiProvider } from "./providers";

export { aiProviders, anyAiProviderConfigured, configuredProviders, providerConfigured, providerVariables, type AiProvider } from "./providers";

import { aiEfforts, aiTasks, type AiEffort, type AiTask } from "./tasks";

export { aiEfforts, aiTasks, type AiEffort, type AiTask } from "./tasks";

const modelName = z.string().trim().regex(/^[\w.:/-]{1,120}$/);
export const taskSettingSchema = z.object({
  provider: z.enum(aiProviders),
  model: modelName.optional().or(z.literal("").transform(() => undefined)),
  effort: z.enum(aiEfforts).optional(),
});
export type TaskSetting = z.infer<typeof taskSettingSchema>;
export const aiTaskSettingsSchema = z.partialRecord(z.enum(aiTasks), taskSettingSchema);
export type AiTaskSettings = z.infer<typeof aiTaskSettingsSchema>;

export function defaultModelFrom(provider: AiProvider, values: AiCredentials): string {
  switch (provider) {
    case "gemini":
      return values.GEMINI_MODEL ?? "gemini-3-flash-preview";
    case "anthropic":
      return values.ANTHROPIC_MODEL ?? "claude-opus-5-5";
    case "openai":
      return values.OPENAI_MODEL ?? "";
    case "openai-compatible":
      return values.OPENAI_COMPATIBLE_MODEL ?? "";
  }
}

export async function defaultModel(provider: AiProvider): Promise<string> {
  return defaultModelFrom(provider, await aiCredentials());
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
export async function resolveTaskSetting(setting: TaskSetting | undefined): Promise<ResolvedAiTask | null> {
  const values = await aiCredentials();
  const ready = aiProviders.filter((provider) => providerReady(provider, values));
  const provider = setting && ready.includes(setting.provider) ? setting.provider : ready[0];
  if (!provider) return null;
  const keepChoice = setting?.provider === provider;
  return {
    provider,
    model: (keepChoice && setting?.model) || defaultModelFrom(provider, values),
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
