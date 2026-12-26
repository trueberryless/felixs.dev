import { describe, expect, test } from "vitest";

import { pickOpenSpot } from "../../src/lib/open-spot";

const noLuck = () => 0;

describe("pickOpenSpot", () => {
  test("keeps away from others", () => {
    const near = { x: 20, y: 0 };
    const far = { x: 0, y: 150 };

    expect(pickOpenSpot([near, far], [{ x: 0, y: 0 }], noLuck)).toBe(far);
  });

  test("does not line up with two others", () => {
    const inLine = { x: 0, y: 220 };
    const aside = { x: 105, y: 160 };

    expect(
      pickOpenSpot(
        [inLine, aside],
        [
          { x: 0, y: 0 },
          { x: 0, y: 100 },
        ],
        noLuck
      )
    ).toBe(aside);
  });

  test("has nowhere to go without spots", () => {
    expect(pickOpenSpot([], [{ x: 0, y: 0 }])).toBeUndefined();
  });
});
