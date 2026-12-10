"use server";

import { isCmsWriteEnabled } from "@/config/env";
import { AiSettingsUnavailableError, saveAiSettings } from "@/data/admin/ai-settings";
import { aiTasks, aiTaskSettingsSchema, configuredProviders } from "@/lib/ai/settings";
import { requireAdmin } from "@/lib/auth/authorization";
import type { AiSettingsState } from "./ai-form-state";

export async function saveAiSettingsAction(state: AiSettingsState, formData: FormData): Promise<AiSettingsState> {
  try {
    await requireAdmin();
  } catch {
    return { ...state, status: "error" };
  }
  if (!isCmsWriteEnabled()) return { ...state, status: "disabled" };

  // A task missing from the form keeps its default provider.
  const raw = Object.fromEntries(
    aiTasks.filter((task) => formData.has(`${task}Provider`)).map((task) => [
      task,
      {
        provider: formData.get(`${task}Provider`),
        model: String(formData.get(`${task}Model`) ?? ""),
        effort: formData.get(`${task}Effort`) || undefined,
      },
    ]),
  );
  const parsed = aiTaskSettingsSchema.safeParse(raw);
  // Only providers with credentials in this deployment can be selected.
  const available = await configuredProviders();
  if (!parsed.success || Object.values(parsed.data).some((setting) => setting && !available.includes(setting.provider))) {
    return { ...state, status: "invalid" };
  }
  const updatedAtValue = String(formData.get("updatedAt") ?? "");
  try {
    const updatedAt = await saveAiSettings(parsed.data, updatedAtValue || null);
    if (!updatedAt) return { ...state, status: "conflict" };
    return { status: "success", updatedAt };
  } catch (error) {
    if (error instanceof AiSettingsUnavailableError) return { ...state, status: "unavailable" };
    console.error("Failed to save AI settings", error);
    return { ...state, status: "error" };
  }
}
