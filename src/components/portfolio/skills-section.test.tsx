// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SkillsSection } from "./skills-section";

const categories = ["Backend", "Infrastructure", "Practices"].map((title, index) => ({ slug: `c${index}`, title, description: "Text", presentation: "badges" as const, skills: [] }));
const copy = { label: "Skills", previous: "Previous", next: "Next" };
let container: HTMLElement;
let root: Root;
let content: number;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  // Three cards of 400px in a 400px track.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(() => content);
  vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function (this: HTMLElement) { return this.parentElement ? [...this.parentElement.children].indexOf(this) * 400 : 0; });
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.restoreAllMocks(); });

const render = () => act(async () => root.render(<SkillsSection categories={categories} copy={copy} />));
const arrow = (label: string) => container.querySelector(`button[aria-label="${label}"]`);
async function scrollTo(left: number) {
  const track = container.querySelector<HTMLElement>('[tabindex="0"]')!;
  await act(async () => { track.scrollLeft = left; track.dispatchEvent(new Event("scroll")); });
}

describe("skills carousel", () => {
  it("keeps both arrows in place and marks the one that leads nowhere", async () => {
    content = 1200; await render();
    expect([arrow("Previous"), arrow("Next")].map((button) => button?.getAttribute("aria-disabled"))).toEqual(["true", "false"]);
    await scrollTo(800);
    expect([arrow("Previous"), arrow("Next")].map((button) => button?.getAttribute("aria-disabled"))).toEqual(["false", "true"]);
  });
  it("names each position after its category and marks the current one", async () => {
    content = 1200; await render(); await scrollTo(400);
    expect(arrow("Infrastructure")?.getAttribute("aria-current")).toBe("true");
    expect(arrow("Backend")?.hasAttribute("aria-current")).toBe(false);
  });
  it("shows no controls when every card fits", async () => {
    content = 400; await render();
    expect(container.querySelectorAll("button")).toHaveLength(0);
    expect(container.querySelectorAll("article")).toHaveLength(3);
  });
});
