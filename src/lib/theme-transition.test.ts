// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";

import { withThemeTransition } from "./theme-transition";

const motion = (reduced: boolean) => vi.stubGlobal("matchMedia", () => ({ matches: reduced }));
const start = (value: unknown) => Object.assign(document, { startViewTransition: value });

afterEach(() => { vi.unstubAllGlobals(); start(undefined); });

describe("theme transition", () => {
  it("changes the theme at once without browser support", () => {
    motion(false); start(undefined);
    const change = vi.fn();
    withThemeTransition(change);
    expect(change).toHaveBeenCalledOnce();
  });
  it("does not animate for visitors who prefer less motion", () => {
    motion(true);
    const transition = vi.fn(); start(transition);
    const change = vi.fn();
    withThemeTransition(change);
    expect(change).toHaveBeenCalledOnce(); expect(transition).not.toHaveBeenCalled();
  });
  it("animates once and cleans up, even when the browser skips the animation", async () => {
    motion(false);
    const change = vi.fn();
    start((update: () => void) => { update(); return { ready: Promise.reject(new Error("skipped")), finished: Promise.resolve() }; });
    withThemeTransition(change);
    expect(change).toHaveBeenCalledOnce();
    expect(document.documentElement.dataset.themeTransition).toBe("");
    await vi.waitFor(() => expect(document.documentElement.dataset.themeTransition).toBeUndefined());
  });
});
