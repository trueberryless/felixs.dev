import type { Point } from "./dot-outline";

/** Where somebody looks, from the middle (0) to the edge (1) of the face. */
export type Glance = Point;

/** At this distance eyes are halfway to the edge. */
const HALFWAY = 40;
const STILL = 0.002;

/** Looks towards a point, and less far the closer it is. */
export function getGlance(from: Point, to: Point): Glance {
  const x = to.x - from.x;
  const y = to.y - from.y;
  const distance = Math.hypot(x, y);
  return { x: x / (distance + HALFWAY), y: y / (distance + HALFWAY) };
}

/**
 * Eases a glance towards its target, whatever the frame rate. Gives back the
 * same glance once it has arrived.
 */
export function stepGlance(from: Glance, to: Glance, time: number): Glance {
  if (from.x === to.x && from.y === to.y) return from;
  if (Math.hypot(to.x - from.x, to.y - from.y) < STILL) return to;
  const part = 1 - Math.exp(-time);
  return {
    x: from.x + (to.x - from.x) * part,
    y: from.y + (to.y - from.y) * part,
  };
}
