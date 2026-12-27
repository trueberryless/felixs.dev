import { describe, expect, test } from "vitest";

import {
  createSpring,
  isResting,
  jumpTo,
  stepSpring,
} from "../../src/lib/spring";

const FEEL = { damping: 0.86, frequency: 62 };

function run(fps: number, seconds: number, feel = FEEL) {
  const spring = createSpring();
  spring.target = 100;
  let highest = 0;
  for (let frame = 0; frame < seconds * fps; frame++) {
    stepSpring(spring, feel, 1 / fps);
    highest = Math.max(highest, spring.value);
  }
  return { highest, spring };
}

describe("stepSpring", () => {
  test("arrives at the target and rests", () => {
    const { spring } = run(60, 0.5);

    expect(spring.value).toBeCloseTo(100, 1);
    expect(isResting(spring)).toBe(true);
  });

  test("moves alike at 60 and 120 frames per second", () => {
    expect(run(60, 0.05).spring.value).toBeCloseTo(
      run(120, 0.05).spring.value,
      4
    );
  });

  test("overshoots only with low damping", () => {
    expect(
      run(120, 1, { damping: 0.4, frequency: 40 }).highest
    ).toBeGreaterThan(110);
    expect(
      run(120, 1, { damping: 1, frequency: 40 }).highest
    ).toBeLessThanOrEqual(100.01);
  });

  test("stays stable after a long pause", () => {
    const spring = createSpring();
    spring.target = 100;
    stepSpring(spring, FEEL, 60);

    expect(Math.abs(spring.value - 100)).toBeLessThan(5);
  });
});

test("jumpTo stops all movement", () => {
  const { spring } = run(60, 0.03);
  jumpTo(spring, 7);

  expect(spring).toEqual({ target: 7, value: 7, velocity: 0 });
});
