import { describe, expect, test } from "vitest";

import { findPlace, getAir, spaceOut } from "../../src/lib/places";
import { createRandom } from "../../src/lib/world";

const MEADOW = { from: 60, to: 1380 };

describe("findPlace", () => {
  test("stays on the meadow and near the wish while it is empty", () => {
    const place = findPlace(MEADOW, 700, [], createRandom(1));
    expect(Math.abs(place - 700)).toBeLessThan(60);
    expect(findPlace(MEADOW, -500, [], createRandom(2))).toBeGreaterThan(59);
  });

  test("never puts two on the same spot, even with the same wish", () => {
    for (let seed = 1; seed < 40; seed++) {
      const random = createRandom(seed);
      const taken: number[] = [];
      for (let count = 0; count < 12; count++)
        taken.push(findPlace(MEADOW, 700, taken, random));
      const sorted = taken.toSorted((a, b) => a - b);
      const gaps = sorted.slice(1).map((x, index) => x - sorted[index]!);
      expect(Math.min(...gaps)).toBeGreaterThan(44);
    }
  });
});

describe("getAir", () => {
  test("shrinks before a meadow gets too full", () => {
    expect(getAir(1440, 5, 44)).toBe(44);
    expect(getAir(390, 5, 44)).toBeLessThan(20);
    expect(getAir(390, 30, 44)).toBe(4);
  });
});

describe("spaceOut", () => {
  test("keeps everyone who has room where they are", () => {
    expect(spaceOut([700, 100, 400], 60, MEADOW)).toEqual([700, 100, 400]);
  });

  test("puts a group side by side around its middle", () => {
    expect(spaceOut([700, 700, 700], 60, MEADOW)).toEqual([640, 700, 760]);
  });

  test("stays on the meadow at its edges", () => {
    expect(spaceOut([1380, 1380], 60, MEADOW)).toEqual([1320, 1380]);
    expect(spaceOut([0, 10], 60, MEADOW)).toEqual([60, 120]);
  });
});
