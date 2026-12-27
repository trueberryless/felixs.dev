import { describe, expect, test } from "vitest";

import { getGlance, stepGlance } from "../../src/lib/glance";

const middle = { x: 0, y: 0 };

describe("getGlance", () => {
  test("looks towards the point, but never past the edge", () => {
    expect(getGlance(middle, { x: -100, y: 0 }).x).toBeLessThan(-0.5);
    expect(getGlance(middle, { x: 0, y: 100 }).y).toBeGreaterThan(0.5);
    const { x, y } = getGlance(middle, { x: 9000, y: 9000 });
    expect(Math.hypot(x, y)).toBeLessThan(1);
  });

  test("looks straight ahead at a point on its face", () => {
    expect(getGlance(middle, middle)).toEqual(middle);
  });
});

describe("stepGlance", () => {
  test("arrives and then stays the same", () => {
    const target = { x: 0.8, y: -0.4 };
    let glance = middle;
    let steps = 0;
    for (; steps < 200 && glance !== target; steps++) {
      glance = stepGlance(glance, target, 0.15);
    }

    expect(glance).toBe(target);
    expect(steps).toBeLessThan(60);
    expect(stepGlance(glance, { ...target }, 0.15)).toBe(glance);
  });

  test("does not depend on the frame rate", () => {
    const target = { x: 1, y: 0 };
    const once = stepGlance(middle, target, 0.2);
    const twice = stepGlance(stepGlance(middle, target, 0.1), target, 0.1);

    expect(twice.x).toBeCloseTo(once.x);
  });
});
