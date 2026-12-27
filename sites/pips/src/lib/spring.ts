const MAX_STEP = 1 / 240;
// A tab coming back from the background would otherwise simulate minutes.
const MAX_SECONDS = 0.1;

export interface Spring {
  target: number;
  value: number;
  velocity: number;
}

export interface SpringFeel {
  /** 1 settles without overshoot, lower values wobble. */
  damping: number;
  /** How fast it reacts, in radians per second. */
  frequency: number;
}

export function createSpring(value = 0): Spring {
  return { target: value, value, velocity: 0 };
}

/** Moves a spring on, in small steps so it feels the same at any frame rate. */
export function stepSpring(
  spring: Spring,
  { damping, frequency }: SpringFeel,
  seconds: number
) {
  let left = Math.min(seconds, MAX_SECONDS);
  while (left > 1e-6) {
    const dt = Math.min(left, MAX_STEP);
    const pull = (spring.target - spring.value) * frequency ** 2;
    const drag = 2 * damping * frequency * spring.velocity;
    spring.velocity += (pull - drag) * dt;
    spring.value += spring.velocity * dt;
    left -= dt;
  }
}

export function isResting(spring: Spring, precision = 0.05): boolean {
  return (
    Math.abs(spring.target - spring.value) < precision &&
    Math.abs(spring.velocity) < precision * 20
  );
}

export function jumpTo(spring: Spring, value: number) {
  spring.target = value;
  spring.value = value;
  spring.velocity = 0;
}
