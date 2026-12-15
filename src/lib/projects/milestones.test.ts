import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { milestoneSources, resolveMilestones } from "./milestones";
import { milestoneProgress, type ProjectMilestones } from "./schemas";

const source = { path: "README.md", ordinal: 0, content: "The API is implemented. Owner acceptance remains pending.", sourceHash: "a".repeat(64), sourceUrl: `https://github.com/owner/repo/blob/${"b".repeat(40)}/README.md` };
const goal = { previousId: null, title: { es: "API", en: "API" }, status: "completed", reason: { es: "La documentación confirma la API.", en: "Documentation confirms the API." }, citations: [{ sourceId: "source-0", quote: "The API is implemented." }] };

describe("AI milestones owned by the portfolio service", () => {
  it("requires identity-attributed evidence for contribution goals and keeps global progress separate", () => {
    expect(resolveMilestones([{ ...goal, scope: "CONTRIBUTION" }], [source], [])).toEqual([]);
    expect(resolveMilestones([{ ...goal, scope: "CONTRIBUTION" }], [{ ...source, path: "contributions/fake.md" }], [])).toEqual([]);
    const personal = resolveMilestones([{ ...goal, scope: "CONTRIBUTION" }], [{ ...source, path: "contributions/pull-42.md", contributorId: "42" }], []);
    expect(milestoneProgress(personal)).toBeNull();
    // The scope is kept, and without attributed evidence the personal goal becomes unverified.
    const moved = resolveMilestones([{ ...goal, previousId: personal[0].id, scope: "PROJECT" }], [source], personal);
    expect(moved[0]).toMatchObject({ id: personal[0].id, scope: "CONTRIBUTION", completed: false, assessment: { status: "unverified", citations: [] } });
  });
  it("accepts readable Markdown quotations without accepting paraphrases or rewriting source code", () => {
    const formatted = { ...source, content: "Activated with `CHAT_ENABLED=true`; see [release 61](https://github.com/owner/repo/pull/61). Owner acceptance remains pending." };
    const citation = { sourceId: "source-0", quote: "Activated with CHAT_ENABLED=true; see release 61." };
    const result = resolveMilestones([{ ...goal, citations: [citation] }], [formatted], []);
    expect(result[0].assessment?.citations[0]).toMatchObject({ quote: citation.quote, sourceHash: formatted.sourceHash });
    expect(resolveMilestones([{ ...goal, citations: [{ ...citation, quote: "Activated with CHAT_ENABLED=false; see release 61." }] }], [formatted], [])).toEqual([]);
    expect(resolveMilestones([{ ...goal, citations: [citation] }], [{ ...formatted, path: "src/config.ts" }], [])).toEqual([]);
  });
  it("assigns identity and evidence server-side and reevaluates the same goal across syncs", () => {
    const first = resolveMilestones([goal], [source], []);
    expect(first[0]).toMatchObject({ id: expect.stringMatching(/^goal-/), weight: 1, completed: true, evidence: source.sourceUrl });
    expect(first[0].assessment?.citations[0]).toMatchObject({ sourceHash: source.sourceHash, path: "README.md" });
    const second = resolveMilestones([{ ...goal, previousId: first[0].id, status: "pending", citations: [{ sourceId: "source-0", quote: "Owner acceptance remains pending." }] }], [source], first);
    expect(second[0].id).toBe(first[0].id);
    expect(second[0].completed).toBe(false);
    expect(milestoneProgress(second)).toBe(0);
  });
  it("never publishes invented sources, invented quotes, unknown identities or duplicate goals", () => {
    expect(resolveMilestones([{ ...goal, citations: [{ sourceId: "invented", quote: source.content }] }], [source], [])).toEqual([]);
    expect(resolveMilestones([{ ...goal, citations: [{ sourceId: "source-0", quote: "Everything is accepted." }] }], [source], [])).toEqual([]);
    expect(resolveMilestones([{ ...goal, previousId: "invented" }], [source], [])[0].id).toMatch(/^goal-/);
    expect(resolveMilestones([goal, goal], [source], [])).toHaveLength(1);
  });
  it("keeps the verified quotes of a goal and drops the invented ones", () => {
    const result = resolveMilestones([{ ...goal, citations: [{ sourceId: "source-0", quote: "Everything was accepted by the owner." }, ...goal.citations] }], [source], []);
    expect(result[0]).toMatchObject({ completed: true, evidence: source.sourceUrl });
    expect(result[0].assessment?.citations.map((citation) => citation.quote)).toEqual(["The API is implemented."]);
  });
  it("drops a citation too short to prove anything without rejecting the goal's other quotes", () => {
    const result = resolveMilestones([{ ...goal, citations: [{ sourceId: "source-0", quote: "API is implemented." }, ...goal.citations] }], [source], []);
    expect(result[0].assessment?.citations.map((citation) => citation.quote)).toEqual(["The API is implemented."]);
    expect(resolveMilestones([{ ...goal, citations: [{ sourceId: "source-0", quote: "API is implemented." }] }], [source], [])).toEqual([]);
  });
  it("keeps at most twenty goals when the answer returns more", () => {
    const result = resolveMilestones(Array.from({ length: 25 }, (_, index) => ({ ...goal, title: { es: `Meta ${index}`, en: `Goal ${index}` } })), [source], []);
    expect(result).toHaveLength(20);
    expect(result[0].title.en).toBe("Goal 0");
  });
  it("matches a previous goal returned without its identity by title", () => {
    const previous = resolveMilestones([goal], [source], []);
    const result = resolveMilestones([{ ...goal, status: "pending", citations: [{ sourceId: "source-0", quote: "Owner acceptance remains pending." }] }], [source], previous);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: previous[0].id, completed: false, assessment: { status: "pending" } });
  });
  it("lets new goals give way when previous goals fill the limit", () => {
    const previous = resolveMilestones(Array.from({ length: 20 }, (_, index) => ({ ...goal, title: { es: `Meta ${index}`, en: `Goal ${index}` } })), [source], []);
    const result = resolveMilestones([{ ...goal, title: { es: "Nueva", en: "New" } }], [source], previous);
    expect(result).toHaveLength(20);
    expect(result.map((milestone) => milestone.id)).toEqual(previous.map((milestone) => milestone.id));
    expect(result.every((milestone) => milestone.assessment?.status === "unverified")).toBe(true);
  });
  it("does not drop existing goals or count unavailable evidence as completed", () => {
    const previous = resolveMilestones([goal], [source], []);
    expect(resolveMilestones([], [], previous)[0]).toMatchObject({ id: previous[0].id, completed: false, evidence: "", assessment: { status: "unverified", reason: { en: "It was not reevaluated in this sync, so it stays unverified." } } });
    expect(resolveMilestones([{ ...goal, previousId: previous[0].id, citations: [] }], [], previous)[0]).toMatchObject({ id: previous[0].id, completed: false, assessment: { status: "unverified", reason: { en: "The cited evidence could not be verified in this sync." } } });
    const unverified = resolveMilestones([{ ...goal, previousId: previous[0].id, status: "unverified", citations: [] }], [], previous);
    expect(unverified[0]).toMatchObject({ completed: false, evidence: "", assessment: { status: "unverified" } });
    expect(resolveMilestones([{ ...goal, previousId: null, status: "unverified", citations: [] }], [], [])).toEqual([]);
  });
  it("can migrate legacy goal IDs without treating their old completion flag as proof", () => {
    const previous: ProjectMilestones = [{ id: "legacy-cms", title: goal.title, weight: 10, completed: true, evidence: "https://example.com/old" }];
    const result = resolveMilestones([{ ...goal, previousId: "legacy-cms", status: "unverified", citations: [] }], [], previous);
    expect(result[0]).toMatchObject({ id: "legacy-cms", weight: 1, completed: false, evidence: "" });
  });
  it("does not allow dependencies, images or metadata to prove milestone completion", () => {
    expect(milestoneSources(["GitHub metadata", "package.json", "assets/demo.png"].map((path) => ({ ...source, path })))).toEqual([]);
    expect(resolveMilestones([], [], [])).toEqual([]);
    expect(milestoneProgress([])).toBeNull();
  });
});
