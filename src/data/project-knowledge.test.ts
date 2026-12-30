import { afterEach, describe, expect, it, vi } from "vitest";
const findMany = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => ({ project: { findMany }, projectDisclosurePolicy: { findMany: async () => [] } }) }));
import { getPublicProjectExtras } from "./project-knowledge";

const text = { summary: "A published project summary.", problem: "A published problem.", solution: "A published solution.", architecture: "A published architecture.", decisions: "Published decisions.", results: "Published results." };
const published = [{ id: "published", title: { es: "Publicado", en: "Published" }, weight: 1, completed: true, evidence: "" }];
function row(repositoryFullName: string) {
  return { slug: "portfolio", integration: { enabled: true }, knowledge: [{ id: "corpus", publishedAt: new Date("2026-10-15T22:00:00Z"), chunks: [], narrative: {
    automatic: true, names: { es: "Proyecto", en: "Project" }, es: text, en: text, assets: [], milestones: published,
    metadata: { repositoryId: "1", repositoryFullName, branch: "main", demoUrl: null, techStack: [], status: "COMPLETED", sourcePaths: [] },
  } }] };
}
afterEach(() => { vi.unstubAllEnvs(); findMany.mockReset(); });
describe("service-owned portfolio milestones", () => {
  it.each([["production", "Mazon64/portafolio"], ["preview", "Mazon64/portafolio"], ["preview", "another/project"]])("uses only the persisted snapshot for %s / %s", async (environment, repository) => {
    vi.stubEnv("VERCEL_ENV", environment); findMany.mockResolvedValue([row(repository)]);
    const { portfolio } = await getPublicProjectExtras(["portfolio"]);
    expect(portfolio.milestones).toEqual(published);
    expect(portfolio.progressPct).toBe(100);
    expect(portfolio.publishedAt).toBe("2026-10-15T22:00:00.000Z");
  });
});
