import { describe, expect, it } from "vitest";

import { carouselStops, nearestStop } from "./carousel-stops";

describe("carousel stops", () => {
  it("has a single stop when every card fits", () => {
    expect(carouselStops([0, 400, 800], 0)).toEqual([0]);
  });
  it("rests on each card and merges the ones that share the end", () => {
    expect(carouselStops([0, 400, 800, 1200], 1200)).toEqual([0, 400, 800, 1200]);
    expect(carouselStops([0, 400, 800, 1200], 600)).toEqual([0, 400, 600]);
  });
  it("finds the closest stop, including past either end", () => {
    expect(nearestStop([0, 400, 600], 390)).toBe(1);
    expect(nearestStop([0, 400, 600], -200)).toBe(0);
    expect(nearestStop([0, 400, 600], 5000)).toBe(2);
  });
});
