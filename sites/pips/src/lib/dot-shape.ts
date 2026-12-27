/** The speed in pixels per second at which the dot is stretched the most. */
const FULL_STRETCH_SPEED = 4200;
const MAX_STRETCH = 0.62;
/** What the background goes around. */
export type Look = "graphic" | "icon" | "surface" | "text";

/** The room between a target and the background around it. */
export const MARGINS: Record<Look, { x: number; y: number }> = {
  graphic: { x: 4, y: 4 },
  icon: { x: 7, y: 7 },
  // The background covers a button or card exactly, so only one is visible.
  surface: { x: 0, y: 0 },
  text: { x: 9, y: 5 },
};

/**
 * The stretch from a velocity as a vector at twice its angle. Moving left and
 * right stretch the same way, so turning around never spins the dot, and a
 * spring overshooting past zero squashes it across.
 */
export function getStretchVector(
  velocityX: number,
  velocityY: number
): { x: number; y: number } {
  const speed = Math.hypot(velocityX, velocityY);
  if (speed < 1) return { x: 0, y: 0 };
  const amount = MAX_STRETCH * Math.tanh(speed / FULL_STRETCH_SPEED);
  const angle = 2 * Math.atan2(velocityY, velocityX);
  return { x: amount * Math.cos(angle), y: amount * Math.sin(angle) };
}

/** A stretch vector as rotation and scales that keep the dot's area. */
export function getStretchTransform(
  x: number,
  y: number
): { angle: number; long: number; short: number } {
  const long = 1 + Math.hypot(x, y);
  return { angle: Math.atan2(y, x) / 2, long, short: 1 / long };
}
