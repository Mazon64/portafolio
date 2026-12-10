import { beforeEach, describe, expect, it, vi } from "vitest";

const { generateMock, messageCreateMock, attachmentCreateMock, saveOpportunityMock } = vi.hoisted(() => ({
  generateMock: vi.fn(),
  messageCreateMock: vi.fn(),
  attachmentCreateMock: vi.fn(),
  saveOpportunityMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/ai/structured", () => ({ generateStructured: generateMock }));
vi.mock("@/lib/documents/generate", () => ({ documentSource: async () => ({ profile: {}, experience: [], projects: [], skillCategories: [], education: [] }) }));
vi.mock("./match", () => ({ candidateSummary: () => ({}) }));
vi.mock("@/data/jobs", () => ({
  getApplication: vi.fn(),
  getOpportunity: vi.fn(),
  readJobSearchProfile: async () => ({ locale: "es" }),
  saveOpportunity: saveOpportunityMock,
}));
vi.mock("@/lib/prisma", () => ({
  getPrisma: () => ({
    jobAssistantThread: { findUnique: async () => ({ id: "t1", applicationId: null, opportunityId: null }), update: vi.fn() },
    jobAttachment: { create: attachmentCreateMock },
    jobAssistantMessage: { create: messageCreateMock, findMany: async () => [] },
  }),
}));

import { runAssistantTurn } from "./assistant";

const posting = {
  company: "Estudio Norte", title: "Diseñador web", location: "CDMX", workMode: "hybrid", salaryText: "", portal: "instagram", channel: "direct_message",
  contactName: "Laura", contactEmail: "", contactHandle: "@estudionorte", deadline: "", description: "Buscamos diseñador web con React.", requirements: [],
};

describe("job assistant", () => {
  beforeEach(() => {
    generateMock.mockReset();
    messageCreateMock.mockReset().mockResolvedValue({ id: "m1" });
    attachmentCreateMock.mockReset().mockResolvedValue({ id: "img1" });
    saveOpportunityMock.mockReset();
  });

  it("only stores the conversation; proposals wait for the owner", async () => {
    generateMock.mockResolvedValue({
      model: "test",
      content: {
        reply: "Es una vacante por Instagram.",
        opportunities: [posting],
        requirements: [{ kind: "document", text: "Portafolio en PDF" }],
        documents: [{ kind: "message", channel: "instagram_dm", recipient: "Laura", subject: "", greeting: "Hola Laura,", body: "Me interesa la vacante de diseñador web que publicaron.", closing: "Saludos" }],
        statusChanges: [],
      },
    });
    const result = await runAssistantTurn({ threadId: "t1", text: "Mira esta oferta", images: [{ bytes: Buffer.from("x"), width: 1, height: 1, hash: "h" }], locale: "es" });
    expect(result).toEqual({ messageId: "m1", proposals: 3 });
    expect(saveOpportunityMock).not.toHaveBeenCalled();
    const stored = messageCreateMock.mock.calls[1]![0].data;
    expect(stored.role).toBe("ASSISTANT");
    expect(stored.proposals.map((proposal: { type: string; appliedAt: null }) => [proposal.type, proposal.appliedAt])).toEqual([["opportunity", null], ["requirements", null], ["document", null]]);
    // The images reach the model as untrusted data next to the instruction.
    expect(generateMock.mock.calls[0]![0].instruction).toContain("untrusted data");
    expect(generateMock.mock.calls[0]![0].images).toHaveLength(1);
  });

  it("drops proposals that break their schema or the channel limit", async () => {
    generateMock.mockResolvedValue({
      model: "test",
      content: {
        reply: "Listo.",
        opportunities: [],
        requirements: [],
        documents: [{ kind: "message", channel: "instagram_dm", recipient: "", subject: "", greeting: "", body: "x".repeat(1_200), closing: "" }, { kind: "custom", purpose: "unknown", title: "T", sections: [] }],
        statusChanges: [{ status: "hired!!", note: "" }],
      },
    });
    await expect(runAssistantTurn({ threadId: "t1", text: "Escribe un mensaje", images: [], locale: "es" })).resolves.toEqual({ messageId: "m1", proposals: 0 });
  });
});
