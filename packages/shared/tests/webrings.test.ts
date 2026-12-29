import { describe, expect, test } from "vitest";

import { getWebringDial, getWebringLinks } from "../src/webrings";

const ring = getWebringLinks({
  name: "Astro",
  owner: "did:plc:abc",
  rkey: "3n4",
});

describe("webrings", () => {
  test("links to the neighbours from this site", () => {
    expect(ring).toEqual({
      home: "https://webring.space/ring/did:plc:abc/3n4",
      name: "Astro",
      next: "https://webring.space/go/did:plc:abc/3n4/next?from=https%3A%2F%2Ffelixs.dev%2F",
      prev: "https://webring.space/go/did:plc:abc/3n4/prev?from=https%3A%2F%2Ffelixs.dev%2F",
    });
  });

  test("nests every further ring inside the one before", () => {
    const dial = getWebringDial([ring, { ...ring, name: "ATproto" }]);
    const [outer, inner] = dial.rings;

    expect(outer?.radius).toBeGreaterThan(inner?.radius ?? Infinity);
    expect(dial.inner).toBeLessThan((inner?.radius ?? 0) - dial.thickness / 2);
  });

  test("puts previous on the left and next on the right", () => {
    const [layout] = getWebringDial([ring]).rings;

    expect(layout?.prev.arrow.x).toBeLessThan(220);
    expect(layout?.next.arrow.x).toBeGreaterThan(220);
    expect(layout?.prev.arrow.y).toBe(220);
  });
});
