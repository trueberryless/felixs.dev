/** The speed in pixels per second at which the dot is stretched the most. */
const FULL_STRETCH_SPEED = 4200;
const MAX_STRETCH = 0.62;
/** Shorter targets are text, which needs air around it. */
export const TEXT_HEIGHT = 28;
const TEXT_MARGIN = { x: 9, y: 5 };
/** Wide bare rows start at the text's edge, so they need air at the sides. */
const ROW_WIDTH = 200;
const ROW_MARGIN = { x: 14, y: 0 };
const CONTROL_MARGIN = { x: 2, y: 2 };
const GRAPHIC_MARGIN = { x: 4, y: 4 };
const NO_MARGIN = { x: 0, y: 0 };

/** Whether a target draws its own box, is a chart part or neither. */
export type Look = "bare" | "graphic" | "surface";

export interface Box {
  height: number;
  width: number;
}

/** The room between a target and the background around it. */
export function getMargin(
  { height, width }: Box,
  look: Look
): { x: number; y: number } {
  // The background covers a button or card exactly, so only one is visible.
  if (look === "surface") return NO_MARGIN;
  if (look === "graphic") return GRAPHIC_MARGIN;
  if (height < TEXT_HEIGHT) return TEXT_MARGIN;
  return width > ROW_WIDTH ? ROW_MARGIN : CONTROL_MARGIN;
}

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
