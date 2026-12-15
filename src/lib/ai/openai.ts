import "server-only";

import OpenAI from "openai";
import type { ZodType } from "zod";

import { DocumentGenerationError } from "@/lib/documents/gemini";
import { platformValue } from "@/lib/platform/settings";
import type { StructuredImage } from "./structured";

function failure(error: unknown, prefix: string): DocumentGenerationError {
  if (error instanceof DocumentGenerationError) return error;
  if (error instanceof OpenAI.APIError) return new DocumentGenerationError(`Generation failed: ${prefix}_HTTP_${error.status ?? "UNKNOWN"}`);
  return new DocumentGenerationError(`Generation failed: ${prefix}_INVALID_RESPONSE`);
}

type Request<T> = {
  system: string;
  source: unknown;
  images: StructuredImage[];
  jsonSchema: Record<string, unknown>;
  validator: ZodType<T>;
  model: string;
  maxTokens: number;
  signal?: AbortSignal;
};

// OpenAI: Responses API with a JSON schema. Strict mode is off because the shared
// schemas use length/bound constraints; the Zod validator enforces them instead.
export async function generateOpenAiStructured<T>(request: Request<T>): Promise<{ content: T; model: string }> {
  const client = new OpenAI({ apiKey: await platformValue("OPENAI_API_KEY"), maxRetries: 2, timeout: 180_000 });
  try {
    const response = await client.responses.create({
      model: request.model,
      instructions: request.system,
      max_output_tokens: request.maxTokens,
      input: [{
        role: "user",
        content: [
          ...request.images.flatMap((image) => [
            { type: "input_text" as const, text: `Source image: ${image.label}` },
            { type: "input_image" as const, detail: "auto" as const, image_url: `data:${image.mimeType};base64,${image.data}` },
          ]),
          { type: "input_text" as const, text: JSON.stringify(request.source) },
        ],
      }],
      text: { format: { type: "json_schema", name: "structured_output", schema: request.jsonSchema, strict: false } },
    }, { signal: request.signal });
    if (response.status === "incomplete") throw new DocumentGenerationError("Generation failed: MAX_TOKENS");
    if (!response.output_text) throw new DocumentGenerationError("Generation failed: OPENAI_EMPTY_RESPONSE");
    return { content: request.validator.parse(JSON.parse(response.output_text)), model: response.model };
  } catch (error) {
    if (request.signal?.aborted) throw new DocumentGenerationError("Generation failed: DEADLINE");
    throw failure(error, "OPENAI");
  }
}

// OpenAI-compatible servers (Ollama, LM Studio, OpenRouter...) commonly implement
// Chat Completions with `response_format`, not the Responses API.
export async function generateCompatibleStructured<T>(request: Request<T>): Promise<{ content: T; model: string }> {
  const client = new OpenAI({
    apiKey: (await platformValue("OPENAI_COMPATIBLE_API_KEY")) || "not-required",
    baseURL: await platformValue("OPENAI_COMPATIBLE_BASE_URL"),
    maxRetries: 1,
    timeout: 300_000,
  });
  try {
    const completion = await client.chat.completions.create({
      model: request.model,
      max_tokens: request.maxTokens,
      response_format: { type: "json_schema", json_schema: { name: "structured_output", schema: request.jsonSchema } },
      messages: [
        { role: "system", content: request.system },
        {
          role: "user",
          content: [
            ...request.images.flatMap((image) => [
              { type: "text" as const, text: `Source image: ${image.label}` },
              { type: "image_url" as const, image_url: { url: `data:${image.mimeType};base64,${image.data}` } },
            ]),
            { type: "text" as const, text: JSON.stringify(request.source) },
          ],
        },
      ],
    }, { signal: request.signal });
    const choice = completion.choices[0];
    if (choice?.finish_reason === "length") throw new DocumentGenerationError("Generation failed: MAX_TOKENS");
    const text = choice?.message.content;
    if (!text) throw new DocumentGenerationError("Generation failed: COMPATIBLE_EMPTY_RESPONSE");
    return { content: request.validator.parse(JSON.parse(text)), model: completion.model || request.model };
  } catch (error) {
    if (request.signal?.aborted) throw new DocumentGenerationError("Generation failed: DEADLINE");
    throw failure(error, "COMPATIBLE");
  }
}
