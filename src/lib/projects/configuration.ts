import "server-only";
import { isCmsWriteEnabled } from "@/config/env";
import { anyAiProviderConfigured, geminiConfigured } from "@/lib/ai/providers";
import { platformFlag } from "@/lib/platform/settings";

export async function projectIntegrationEnabled(): Promise<boolean> {
  return isCmsWriteEnabled() && (await platformFlag("PROJECT_INTEGRATION_ENABLED"));
}
// Narratives and image analysis can use any provider chosen in Settings → AI.
export async function projectAiEnabled(): Promise<boolean> {
  return (await projectIntegrationEnabled()) && (await anyAiProviderConfigured());
}
// Embeddings stay on Gemini because the vector column is tied to its dimensions.
export async function projectRagEnabled(): Promise<boolean> {
  return (await projectAiEnabled()) && (await geminiConfigured()) && (await platformFlag("PROJECT_RAG_ENABLED"));
}
