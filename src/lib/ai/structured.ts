import "server-only";

import type { ZodType } from "zod";

import { DocumentGenerationError, generateStructuredDocument, structuredSystemInstruction } from "@/lib/documents/gemini";
import { generateAnthropicStructured } from "./anthropic";
import { generateCompatibleStructured, generateOpenAiStructured } from "./openai";
import { generationSignature, resolveAiTask, type ResolvedAiTask } from "./settings";
import type { StructuredDomain } from "./tasks";

export type StructuredImage = { label: string; mimeType: "image/webp"; data: string };

export type StructuredRequest<T> = {
  instruction: string;
  source: unknown;
  responseSchema: Record<string, unknown>;
  validator: ZodType<T>;
  domain?: StructuredDomain;
  images?: StructuredImage[];
  projectOutputTokens?: 8_192 | 16_384 | 32_768;
  projectReasoning?: "low" | "medium";
  // A lighter Gemini model for bounded extraction work; other providers use their task model.
  model?: string;
  // Preresolved routing, so a multi-call job uses one provider throughout.
  resolved?: ResolvedAiTask | null;
};

export async function resolveStructuredTask(domain: StructuredDomain): Promise<ResolvedAiTask | null> {
  return resolveAiTask(domain);
}

// Provider-neutral structured generation. Every provider gets the same guardrails,
// the same JSON schema and the same Zod validation of the returned data.
export async function generateStructured<T>(request: StructuredRequest<T>): Promise<{ content: T; model: string }> {
  const domain = request.domain ?? "documents";
  const resolved = request.resolved === undefined ? await resolveStructuredTask(domain) : request.resolved;
  if (!resolved) throw new DocumentGenerationError("No AI provider is configured");
  const images = request.images ?? [];
  if (images.length > 8 || images.some((image) => image.data.length > 1_400_000)) {
    throw new DocumentGenerationError("Image budget exceeded");
  }
  if (resolved.provider === "gemini") {
    return generateStructuredDocument({ ...request, domain, images, model: request.model || resolved.model });
  }
  const shared = {
    system: structuredSystemInstruction(request.instruction, domain),
    source: request.source,
    images,
    jsonSchema: request.responseSchema,
    validator: request.validator,
    model: resolved.model,
  };
  const prefixed = (result: { content: T; model: string }) => ({ content: result.content, model: `${resolved.provider}:${result.model}` });
  switch (resolved.provider) {
    case "anthropic":
      // Room for adaptive thinking plus the structured answer.
      return prefixed(await generateAnthropicStructured({ ...shared, effort: resolved.effort, maxTokens: 32_000 }));
    case "openai":
      return prefixed(await generateOpenAiStructured({ ...shared, maxTokens: 32_000 }));
    case "openai-compatible":
      // Self-hosted models often cap output lower, so compatible endpoints keep 16k at most.
      return prefixed(await generateCompatibleStructured({ ...shared, maxTokens: Math.min(request.projectOutputTokens ?? 8_192, 16_384) }));
  }
}

// Cache key for work produced by the task's provider (image analysis, corpus hashes).
export async function structuredSignature(domain: StructuredDomain) {
  return generationSignature(await resolveStructuredTask(domain));
}
