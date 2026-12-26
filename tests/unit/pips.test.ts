import { describe, expect, test } from "vitest";

import { getEyePath, getFace, mixFaces } from "../../src/lib/face";
import { getGooPath } from "../../src/lib/goo";
import { getOutfits } from "../../src/lib/outfit";

const JULY = new Date("2026-07-10T12:00:00");
const CHRISTMAS = new Date("2026-12-24T12:00:00");

describe("mixFaces", () => {
  test("morphs from one mood to another", () => {
    const awake = getFace("awake");
    const happy = getFace("happy");

    expect(mixFaces(awake, happy, 0)).toEqual(awake);
    expect(mixFaces(awake, happy, 1).width).toBeCloseTo(happy.width);
    expect(mixFaces(awake, happy, 0.5).width).toBeCloseTo(
      (awake.width + happy.width) / 2
    );
  });
});

describe("getEyePath", () => {
  test("draws a long eye as an arch that is still closed", () => {
    expect(getEyePath(getFace("awake").left, -8, -2)).toBe(
      "M-8.01 3.50Q-8.00 -18.50 -7.99 3.50"
    );
  });
});

describe("getGooPath", () => {
  const big = { radius: 22, x: 0, y: 0 };

  test("connects two drops until they are too far apart", () => {
    const small = { radius: 7, x: 50, y: 0 };

    expect(getGooPath(big, small, 115)).toMatch(/^M.+Z$/);
    expect(getGooPath(big, small, 115)).not.toContain("NaN");
    expect(getGooPath(big, { ...small, x: 120 }, 115)).toBe("");
  });

  test("draws nothing while one drop is inside the other", () => {
    expect(getGooPath(big, { radius: 7, x: 4, y: 0 }, 115)).toBe("");
  });
});

describe("getOutfits", () => {
  test("grows a sprout and then a flower", () => {
    const now = JULY.getTime();

    expect(getOutfits("/blog", JULY, now)).toEqual([]);
    expect(getOutfits("/blog", JULY, now - 60_000)).toEqual(["sprout"]);
    expect(getOutfits("/blog", JULY, now - 180_000)).toEqual(["flower"]);
  });

  test("dresses for the page and the season", () => {
    const now = CHRISTMAS.getTime();

    expect(getOutfits("/music/", CHRISTMAS, now)).toEqual(["headphones"]);
    expect(getOutfits("/books", CHRISTMAS, now)).toEqual([
      "glasses",
      "santa-hat",
    ]);
  });

  test("celebrates only on a few days", () => {
    const getHat = (date: string) => {
      const now = new Date(`${date}T12:00:00`);
      return getOutfits("/", now, now.getTime());
    };

    expect(getHat("2026-10-31")).toEqual(["witch-hat"]);
    expect(getHat("2026-11-15")).toEqual([]);
    expect(getHat("2026-12-31")).toEqual(["party-hat"]);
    expect(getHat("2027-01-02")).toEqual([]);
    expect(getHat("2027-02-14")).toEqual(["heart"]);
  });
});
