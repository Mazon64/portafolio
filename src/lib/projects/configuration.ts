import "server-only";
import { isCmsWriteEnabled } from "@/config/env";
import { anyAiProviderConfigured, geminiConfigured } from "@/lib/ai/providers";

export function projectIntegrationEnabled() {
  return isCmsWriteEnabled() && process.env.PROJECT_INTEGRATION_ENABLED?.trim() === "true";
}
// Narratives and image analysis can use any provider chosen in Settings → AI.
export function projectAiEnabled() {
  return projectIntegrationEnabled() && anyAiProviderConfigured();
}
// Embeddings stay on Gemini because the vector column is tied to its dimensions.
export function projectRagEnabled() {
  return projectAiEnabled() && geminiConfigured() && process.env.PROJECT_RAG_ENABLED?.trim() === "true";
}
