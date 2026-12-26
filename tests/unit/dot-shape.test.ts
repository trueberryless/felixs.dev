import { describe, expect, test } from "vitest";

import { getStretchTransform, getStretchVector } from "../../src/lib/dot-shape";

describe("getStretchVector", () => {
  test("is the same in opposite directions", () => {
    const right = getStretchVector(3000, 0);
    const left = getStretchVector(-3000, 0);

    expect(left.x).toBeCloseTo(right.x);
    expect(left.y).toBeCloseTo(right.y);
  });

  test("grows with speed up to a limit", () => {
    const slow = getStretchVector(500, 0).x;
    const fast = getStretchVector(5000, 0).x;

    expect(fast).toBeGreaterThan(slow);
    expect(getStretchVector(1e6, 0).x).toBeLessThanOrEqual(0.62);
    expect(getStretchVector(0, 0)).toEqual({ x: 0, y: 0 });
  });
});

test("getStretchTransform keeps the area", () => {
  const { long, short } = getStretchTransform(0.3, 0.2);

  expect(long * short).toBeCloseTo(1);
});
