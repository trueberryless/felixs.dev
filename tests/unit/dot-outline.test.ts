import { describe, expect, test } from "vitest";

import {
  getBounds,
  getBoxOutline,
  getDropOutline,
  getHullOutline,
  mixOutlines,
} from "../../src/lib/dot-outline";

const SQUARE = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
  { x: 0, y: 100 },
];

describe("getBoxOutline", () => {
  test("is as big as the box", () => {
    const bounds = getBounds(
      getBoxOutline({ height: 40, radius: 12, width: 100 })
    );

    expect(bounds.width).toBeCloseTo(100, 0);
    expect(bounds.height).toBeCloseTo(40, 0);
  });
});

describe("getHullOutline", () => {
  test("goes around the corners with a margin", () => {
    const { middle, outline } = getHullOutline(SQUARE, 10);

    expect(middle.x).toBeCloseTo(50);
    expect(middle.y).toBeCloseTo(50);
    expect(getBounds(outline).width).toBeCloseTo(120, 0);
  });

  test("ignores corners inside the shape", () => {
    expect(getHullOutline([...SQUARE, { x: 50, y: 50 }], 10)).toEqual(
      getHullOutline(SQUARE, 10)
    );
  });
});

describe("getDropOutline", () => {
  test("keeps the front a full circle and only grows behind it", () => {
    const { height, width, x } = getBounds(
      getDropOutline([
        { radius: 7, x: 0, y: 0 },
        { radius: 2, x: -30, y: 0 },
      ])
    );

    expect(x + width / 2).toBeCloseTo(7, 1);
    expect(x - width / 2).toBeCloseTo(-32, 1);
    expect(height).toBeCloseTo(14, 1);
  });
});

describe("mixOutlines", () => {
  test("starts at one outline and ends at the other", () => {
    const dot = getBoxOutline({ height: 14, radius: 7, width: 14 });
    const { outline } = getHullOutline(SQUARE, 10);

    expect(mixOutlines(dot, outline, 0)).toEqual(dot);
    expect(getBounds(mixOutlines(dot, outline, 1)).width).toBeCloseTo(120, 0);
  });
});
