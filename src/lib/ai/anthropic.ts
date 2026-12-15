import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { transformJSONSchema } from "@anthropic-ai/sdk/lib/transform-json-schema";
import type { ZodType } from "zod";

import { DocumentGenerationError } from "@/lib/documents/gemini";
import { platformValue } from "@/lib/platform/settings";
import type { AiEffort } from "./settings";
import type { StructuredImage } from "./structured";

// Models that accept the server-side refusal fallback ("default" routes by category).
const FALLBACK_MODELS = new Set(["claude-fable-5-2", "claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5"]);

async function client() {
  return new Anthropic({ apiKey: await platformValue("ANTHROPIC_API_KEY"), maxRetries: 2, timeout: 180_000 });
}

function failure(error: unknown): DocumentGenerationError {
  if (error instanceof DocumentGenerationError) return error;
  if (error instanceof Anthropic.RateLimitError) return new DocumentGenerationError("Generation failed: ANTHROPIC_RATE_LIMITED");
  if (error instanceof Anthropic.AuthenticationError) return new DocumentGenerationError("Generation failed: ANTHROPIC_AUTHENTICATION");
  if (error instanceof Anthropic.APIError) return new DocumentGenerationError(`Generation failed: ANTHROPIC_HTTP_${error.status ?? "UNKNOWN"}`);
  // Never expose provider messages, submitted text or credentials.
  return new DocumentGenerationError("Generation failed: ANTHROPIC_INVALID_RESPONSE");
}

export async function generateAnthropicStructured<T>({
  system,
  source,
  images,
  jsonSchema,
  validator,
  model,
  effort,
  maxTokens,
  signal,
}: {
  system: string;
  source: unknown;
  images: StructuredImage[];
  jsonSchema: Record<string, unknown>;
  validator: ZodType<T>;
  model: string;
  effort: AiEffort;
  maxTokens: number;
  signal?: AbortSignal;
}): Promise<{ content: T; model: string }> {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    ...images.flatMap((image): Anthropic.Beta.BetaContentBlockParam[] => [
      { type: "text", text: `Source image: ${image.label}` },
      { type: "image", source: { type: "base64", media_type: image.mimeType, data: image.data } },
    ]),
    { type: "text", text: JSON.stringify(source) },
  ];
  try {
    const stream = (await client()).beta.messages.stream({
      model,
      max_tokens: maxTokens,
      system,
      thinking: { type: "adaptive" },
      messages: [{ role: "user", content }],
      output_config: {
        effort,
        // Unsupported constraints (lengths, bounds) move into descriptions; the Zod
        // validator below still enforces them.
        format: { type: "json_schema", schema: transformJSONSchema(jsonSchema as never) as Record<string, unknown> },
      },
      ...(FALLBACK_MODELS.has(model)
        ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
        : {}),
    }, { signal });
    const message = await stream.finalMessage();
    if (message.stop_reason === "refusal") throw new DocumentGenerationError("Generation failed: ANTHROPIC_REFUSAL");
    if (message.stop_reason === "max_tokens") throw new DocumentGenerationError("Generation failed: MAX_TOKENS");
    const text = message.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("");
    if (!text) throw new DocumentGenerationError("Generation failed: ANTHROPIC_EMPTY_RESPONSE");
    return { content: validator.parse(JSON.parse(text)), model: message.model };
  } catch (error) {
    if (signal?.aborted) throw new DocumentGenerationError("Generation failed: DEADLINE");
    throw failure(error);
  }
}
