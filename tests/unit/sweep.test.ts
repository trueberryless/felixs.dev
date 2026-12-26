import { describe, expect, test } from "vitest";

import { getSweep } from "../../src/lib/sweep";

const end = { x: 300, y: 100 };

describe("getSweep", () => {
  test("starts on the first spot and ends at rest on the last", () => {
    const { keyframes } = getSweep(
      [
        [
          { x: 100, y: 100 },
          { x: 200, y: 100 },
        ],
      ],
      end
    );

    expect(keyframes[0]!["transform"]).toBe(
      "translate(-200.00px, 0.00px) scale(1.000, 1.000)"
    );
    expect(keyframes.at(-1)!["transform"]).toBe(
      "translate(0.00px, 0.00px) scale(1.000, 1.000)"
    );
  });

  test("passes the spots in order, over several lines too", () => {
    const { passedAt } = getSweep(
      [
        [
          { x: 0, y: 0 },
          { x: 200, y: 0 },
        ],
        [
          { x: 0, y: 100 },
          { x: 200, y: 100 },
        ],
      ],
      end
    );

    expect(passedAt).toHaveLength(4);
    expect(passedAt).toEqual(passedAt.toSorted((a, b) => a - b));
    expect(passedAt[0]).toBe(0);
    expect(passedAt.at(-1)).toBeLessThan(1);
  });
});
