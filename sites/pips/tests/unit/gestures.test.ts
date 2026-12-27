import { describe, expect, test } from "vitest";

import { findLoop } from "../../src/lib/gestures";

function getArc(turn: number, radius = 80) {
  return Array.from({ length: 30 }, (_, index) => {
    const angle = (index / 29) * turn * 2 * Math.PI;
    return {
      x: 400 + Math.cos(angle) * radius + (index % 3),
      y: 300 + Math.sin(angle) * radius,
    };
  });
}

describe("findLoop", () => {
  test("finds a circle drawn by hand, in either direction", () => {
    const loop = findLoop(getArc(0.95));

    expect(loop?.x).toBeCloseTo(400, -1);
    expect(loop?.y).toBeCloseTo(300, -1);
    expect(findLoop(getArc(-0.95))).toBeDefined();
  });

  test("ignores half circles, tiny ones and straight lines", () => {
    expect(findLoop(getArc(0.5))).toBeUndefined();
    expect(findLoop(getArc(1, 10))).toBeUndefined();
    expect(
      findLoop(Array.from({ length: 30 }, (_, x) => ({ x: x * 9, y: 40 })))
    ).toBeUndefined();
  });
});
