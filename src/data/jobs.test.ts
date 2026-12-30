import { beforeEach, describe, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => ({
  db: {
    documentArtifact: { findFirst: vi.fn() },
    shareLink: { findUnique: vi.fn(), create: vi.fn(), upsert: vi.fn(), update: vi.fn() },
    shareLinkView: { createMany: vi.fn() },
    jobApplicationEvent: { create: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => db }));

import { createShareLink, openShareLink } from "./jobs";
import { hashSecretToken } from "@/lib/security/secrets";

const token = "a".repeat(43);
const link = (overrides: Record<string, unknown> = {}, status = "DRAFT") => ({
  id: "l1", applicationId: "a1", revokedAt: null, expiresAt: new Date(Date.now() + 60_000), viewCount: 0, firstViewedAt: null,
  artifact: { id: "d1", kind: "ATS_CV", locale: "ES", title: "CV", content: {}, status }, ...overrides,
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("AUTH_SECRET", "test-secret-with-enough-length");
  db.$transaction.mockImplementation(async (run: (tx: typeof db) => unknown) => run(db));
  db.shareLinkView.createMany.mockResolvedValue({ count: 1 });
  db.jobApplicationEvent.create.mockResolvedValue({ id: "e1" });
  db.documentArtifact.findFirst.mockResolvedValue({ id: "d1" });
});

describe("opening a private link", () => {
  it("shows a current document and counts the visit", async () => {
    db.shareLink.findUnique.mockResolvedValue(link());
    await expect(openShareLink(token, "visitor")).resolves.toMatchObject({ artifactId: "d1", viewEventId: "e1" });
  });

  it.each([
    ["archived", link({}, "ARCHIVED")],
    ["revoked", link({ revokedAt: new Date() })],
    ["expired", link({ expiresAt: new Date(0) })],
  ])("does not open or count a %s document", async (_name, row) => {
    db.shareLink.findUnique.mockResolvedValue(row);
    await expect(openShareLink(token, "visitor")).resolves.toBeNull();
    expect(db.shareLinkView.createMany).not.toHaveBeenCalled();
  });
});

describe("creating a private link", () => {
  it("only looks for documents that are not archived", async () => {
    db.documentArtifact.findFirst.mockResolvedValue(null);
    await expect(createShareLink("a1", "d1", 30)).resolves.toBeNull();
    expect(db.documentArtifact.findFirst.mock.calls[0]![0].where.status).toEqual({ not: "ARCHIVED" });
    expect(db.shareLink.create).not.toHaveBeenCalled();
  });

  it("returns the same link when an operation is retried", async () => {
    db.shareLink.upsert.mockResolvedValue({ id: "l1", revokedAt: null });
    const first = await createShareLink("a1", "d1", 30, "after:none");
    const retry = await createShareLink("a1", "d1", 30, "after:none");
    const next = await createShareLink("a1", "d1", 30, "after:event-1");
    expect(retry!.token).toBe(first!.token);
    expect(next!.token).not.toBe(first!.token);
    expect(first!.token).toMatch(/^[A-Za-z0-9_-]{40,64}$/);
    expect(db.shareLink.upsert.mock.calls[0]![0].where.tokenHash).toBe(hashSecretToken(first!.token));
    expect(db.shareLink.create).not.toHaveBeenCalled();
  });

  it("does not reactivate a link the owner revoked", async () => {
    db.shareLink.upsert.mockResolvedValue({ id: "l1", revokedAt: new Date() });
    db.shareLink.create.mockResolvedValue({ id: "l2" });
    await expect(createShareLink("a1", "d1", 30, "after:none")).resolves.toMatchObject({ id: "l2" });
  });
});
