import { beforeEach, describe, expect, it, vi } from "vitest";

const { policies, db, store } = vi.hoisted(() => {
  const policies = vi.fn();
  const projects = vi.fn();
  return {
    policies,
    store: new Map<string, unknown>(),
    db: {
      profile: { findUnique: vi.fn() }, experience: { findMany: vi.fn() }, education: { findMany: vi.fn() },
      skillCategory: { findMany: vi.fn() }, project: { findMany: projects }, projectDisclosurePolicy: { findMany: policies },
    },
  };
});

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: vi.fn() }));
// Stands in for the data cache: one entry per key and arguments, never invalidated,
// which is what remains when a tag invalidation fails.
vi.mock("next/cache", () => ({
  unstable_cache: (run: (...args: unknown[]) => Promise<unknown>, key: string[]) => async (...args: unknown[]) => {
    const id = JSON.stringify([key, args]);
    if (!store.has(id)) store.set(id, JSON.parse(JSON.stringify(await run(...args))));
    return store.get(id);
  },
}));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => db }));

import { getCvContent, getDocumentSourceContent, getPortfolioContent } from "./portfolio";
import { defaultDisclosure } from "@/lib/projects/disclosure";

const policy = (revision: string, mode: "FULL" | "INTERNAL") => [{ projectId: "p1", revision, project: { slug: "secret" }, policy: { ...defaultDisclosure, mode } }];

beforeEach(() => {
  vi.clearAllMocks();
  store.clear();
  policies.mockResolvedValue(policy("v1", "FULL"));
  db.profile.findUnique.mockResolvedValue({ fullName: "Ada", email: null, socialLinks: [], translations: [{ title: "Dev", longBio: "Bio", contactText: "Hi" }] });
  for (const model of [db.experience, db.education, db.skillCategory]) model.findMany.mockResolvedValue([]);
  db.project.findMany.mockResolvedValue([{ id: "p1", slug: "secret", demoUrl: null, repositoryUrl: null, techStack: [], status: "IN_PROGRESS", progressPct: 0, lastTelemetryAt: null, translations: [{ name: "Secret", summary: "S", detailedInfo: "D" }] }]);
});

describe("public content cache", () => {
  it("reuses the content between visits, separately for the CV and each language", async () => {
    await getPortfolioContent("es");
    await getPortfolioContent("es");
    expect(db.project.findMany).toHaveBeenCalledTimes(1);
    await getCvContent("es");
    await getPortfolioContent("en");
    expect(db.project.findMany).toHaveBeenCalledTimes(3);
  });

  it("hides a restricted project at once, without waiting for the cache to expire", async () => {
    expect((await getPortfolioContent("es")).projects).toHaveLength(1);
    policies.mockResolvedValue(policy("v2", "INTERNAL"));
    expect((await getPortfolioContent("es")).projects).toEqual([]);
  });

  it("does not store content read while a policy was changing", async () => {
    policies.mockResolvedValueOnce(policy("v1", "FULL")).mockResolvedValue(policy("v2", "INTERNAL"));
    await expect(getPortfolioContent("es")).rejects.toThrow("Publication changed");
    expect(store.size).toBe(0);
  });

  it("always generates documents from current data", async () => {
    await getDocumentSourceContent("es", "documents");
    await getDocumentSourceContent("es", "documents");
    expect(db.project.findMany).toHaveBeenCalledTimes(2);
  });
});
