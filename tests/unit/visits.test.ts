import { describe, expect, test } from "vitest";

import {
  MAX_SAMPLES,
  VISIT_MS,
  isAround,
  isVisitorId,
  parsePlace,
  parseWay,
} from "../../src/lib/visits";

const SAMPLE = { isTap: false, time: 120, x: 0.4, y: 0.9 };

describe("isVisitorId", () => {
  test("accepts random UUIDs only", () => {
    expect(isVisitorId("6f9b2c1e-1d2a-4f5b-9c3d-0a1b2c3d4e5f")).toBe(true);
    expect(isVisitorId("../../etc/passwd")).toBe(false);
    expect(isVisitorId(42)).toBe(false);
  });
});

describe("parsePlace", () => {
  test("knows the places of the world", () => {
    expect(parsePlace("reading")).toBe("reading");
    expect(parsePlace("reading/../x")).toBeUndefined();
  });
});

describe("parseWay", () => {
  test("keeps what others need and nothing else", () => {
    expect(parseWay([{ ...SAMPLE, secret: "x" }])).toEqual([SAMPLE]);
    expect(parseWay([])).toEqual([]);
  });

  test("refuses places off the screen and endless ways", () => {
    expect(parseWay([{ ...SAMPLE, x: 1.2 }])).toBeUndefined();
    expect(parseWay([{ ...SAMPLE, y: Number.NaN }])).toBeUndefined();
    expect(parseWay([{ ...SAMPLE, time: 1e9 }])).toBeUndefined();
    expect(parseWay("way")).toBeUndefined();
    expect(
      parseWay(Array.from({ length: MAX_SAMPLES + 1 }, () => SAMPLE))
    ).toBeUndefined();
  });
});

describe("isAround", () => {
  test("forgets visitors who went quiet", () => {
    expect(isAround({ time: 1000, way: [] }, 1000 + VISIT_MS - 1)).toBe(true);
    expect(isAround({ time: 1000, way: [] }, 1000 + VISIT_MS)).toBe(false);
  });
});
