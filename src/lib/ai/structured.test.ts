import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const m = vi.hoisted(() => ({ gemini: vi.fn(), anthropic: vi.fn(), openai: vi.fn(), compatible: vi.fn(), resolve: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/documents/gemini", () => ({
  generateStructuredDocument: m.gemini,
  structuredSystemInstruction: (instruction: string, domain: string) => `[${domain}] ${instruction}`,
  DocumentGenerationError: class DocumentGenerationError extends Error {},
}));
vi.mock("./anthropic", () => ({ generateAnthropicStructured: m.anthropic }));
vi.mock("./openai", () => ({ generateOpenAiStructured: m.openai, generateCompatibleStructured: m.compatible }));
vi.mock("./settings", async (original) => ({ ...(await original<typeof import("./settings")>()), resolveAiTask: m.resolve }));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => ({}) }));

import { generateStructured, structuredSignature } from "./structured";

const request = { instruction: "Write", source: { a: 1 }, responseSchema: { type: "object" }, validator: z.object({ ok: z.boolean() }) };

describe("structured generation dispatch", () => {
  beforeEach(() => vi.resetAllMocks());

  it("keeps Gemini on the existing pipeline with the task model", async () => {
    m.resolve.mockResolvedValue({ provider: "gemini", model: "gemini-task", effort: "medium" });
    m.gemini.mockResolvedValue({ content: { ok: true }, model: "gemini-task" });
    await expect(generateStructured(request)).resolves.toEqual({ content: { ok: true }, model: "gemini-task" });
    expect(m.gemini).toHaveBeenCalledWith(expect.objectContaining({ domain: "documents", model: "gemini-task", images: [] }));
    expect(m.resolve).toHaveBeenCalledWith("documents");
  });

  it("sends Claude the shared guardrails, schema and effort, and prefixes the model", async () => {
    m.resolve.mockResolvedValue({ provider: "anthropic", model: "claude-opus-5-5", effort: "high" });
    m.anthropic.mockResolvedValue({ content: { ok: true }, model: "claude-opus-5-5" });
    const result = await generateStructured({ ...request, domain: "projects" });
    expect(result.model).toBe("anthropic:claude-opus-5-5");
    expect(m.anthropic).toHaveBeenCalledWith(expect.objectContaining({ system: "[projects] Write", jsonSchema: { type: "object" }, effort: "high", maxTokens: 32_000, model: "claude-opus-5-5" }));
    expect(m.gemini).not.toHaveBeenCalled();
  });

  it("routes OpenAI-compatible endpoints with a bounded output budget", async () => {
    m.compatible.mockResolvedValue({ content: { ok: true }, model: "llama" });
    const result = await generateStructured({ ...request, resolved: { provider: "openai-compatible", model: "llama", effort: "medium" }, projectOutputTokens: 16_384 });
    expect(result.model).toBe("openai-compatible:llama");
    expect(m.compatible).toHaveBeenCalledWith(expect.objectContaining({ maxTokens: 16_384 }));
    expect(m.resolve).not.toHaveBeenCalled();
  });

  it("keeps compatible endpoints at 16k even when the project asks for more", async () => {
    m.compatible.mockResolvedValue({ content: { ok: true }, model: "llama" });
    await generateStructured({ ...request, resolved: { provider: "openai-compatible", model: "llama", effort: "medium" }, projectOutputTokens: 32_768 });
    expect(m.compatible).toHaveBeenCalledWith(expect.objectContaining({ maxTokens: 16_384 }));
  });

  it("fails closed without a provider or over the image budget", async () => {
    m.resolve.mockResolvedValue(null);
    await expect(generateStructured(request)).rejects.toThrow("No AI provider is configured");
    const images = Array.from({ length: 9 }, () => ({ label: "x", mimeType: "image/webp" as const, data: "a" }));
    await expect(generateStructured({ ...request, images, resolved: { provider: "openai", model: "o", effort: "medium" } })).rejects.toThrow("Image budget exceeded");
    expect(m.openai).not.toHaveBeenCalled();
    await expect(structuredSignature("documents")).resolves.toBe("unconfigured");
  });
});
