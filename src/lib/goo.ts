import type { Circle, Point } from "./dot-outline";

// Where the neck leaves each drop, as an angle from the line between them. It
// stays near the edge, since friends have see-through eyes.
const WIDE_ANGLE = 0.72;
const THIN_ANGLE = 0.45;
const THINNEST = 0.6;

/**
 * The neck between two drops that pull apart. It gets thinner on the way and
 * is gone once their middles are `reach` apart.
 */
export function getGooPath(a: Circle, b: Circle, reach: number): string {
  const distance = Math.hypot(b.x - a.x, b.y - a.y);
  if (distance >= reach || distance <= Math.abs(a.radius - b.radius)) return "";

  const touching = a.radius + b.radius;
  const gap = Math.max(0, distance - touching);
  const left = 1 - gap / Math.max(1, reach - touching);
  const angle = THIN_ANGLE + (WIDE_ANGLE - THIN_ANGLE) * left ** 2;
  const neck = THINNEST + Math.min(a.radius, b.radius) * 0.85 * left ** 2.4;

  const along = { x: (b.x - a.x) / distance, y: (b.y - a.y) / distance };
  /** A point some way from `a` towards `b`, and some way to the side. */
  const place = (forward: number, side: number): Point => ({
    x: a.x + along.x * forward - along.y * side,
    y: a.y + along.y * forward + along.x * side,
  });
  const startA = Math.cos(angle) * a.radius;
  const startB = distance - Math.cos(angle) * b.radius;
  const middle = (startA + startB) / 2;
  const sideA = Math.sin(angle) * a.radius;
  const sideB = Math.sin(angle) * b.radius;
  // Bending close to the drops keeps the thread between them straight.
  const bendA = startA + (middle - startA) * 0.45;
  const bendB = startB - (startB - middle) * 0.45;

  return [
    `M${format(place(startA, sideA))}`,
    `Q${format(place(bendA, neck))} ${format(place(middle, neck))}`,
    `Q${format(place(bendB, neck))} ${format(place(startB, sideB))}`,
    `L${format(place(startB, -sideB))}`,
    `Q${format(place(bendB, -neck))} ${format(place(middle, -neck))}`,
    `Q${format(place(bendA, -neck))} ${format(place(startA, -sideA))}Z`,
  ].join("");
}

function format({ x, y }: Point) {
  return `${x.toFixed(2)} ${y.toFixed(2)}`;
}
