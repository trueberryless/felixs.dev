export interface Point {
  x: number;
  y: number;
}

/** Points around a convex shape, one per direction, relative to its middle. */
export type Outline = Point[];

const SAMPLES = 64;
// Half a step off the axes, so every direction has exactly one corner.
const DIRECTIONS: Point[] = Array.from({ length: SAMPLES }, (_, index) => {
  const angle = ((index + 0.5) / SAMPLES) * 2 * Math.PI;
  return { x: Math.cos(angle), y: Math.sin(angle) };
});

export function getBoxOutline({
  height,
  radius,
  width,
}: {
  height: number;
  radius: number;
  width: number;
}): Outline {
  const round = Math.max(0, Math.min(radius, width / 2, height / 2));
  return DIRECTIONS.map(({ x, y }) => ({
    x: Math.sign(x) * (width / 2 - round) + x * round,
    y: Math.sign(y) * (height / 2 - round) + y * round,
  }));
}

/** The outline around some corners, with a rounded margin. */
export function getHullOutline(
  corners: Point[],
  margin: number
): { middle: Point; outline: Outline } {
  const points = DIRECTIONS.map((direction) => {
    const corner = getFurthest(corners, direction);
    return {
      x: corner.x + direction.x * margin,
      y: corner.y + direction.y * margin,
    };
  });
  const { x, y } = getBounds(points);
  return {
    middle: { x, y },
    outline: points.map((point) => ({ x: point.x - x, y: point.y - y })),
  };
}

export interface Circle extends Point {
  radius: number;
}

/** The outline around some circles, like a drop around a head and its tail. */
export function getDropOutline(circles: Circle[]): Outline {
  return DIRECTIONS.map((direction) => {
    let furthest: Point = { x: 0, y: 0 };
    let reach = Number.NEGATIVE_INFINITY;
    for (const { radius, x, y } of circles) {
      const distance = x * direction.x + y * direction.y + radius;
      if (distance <= reach) continue;
      reach = distance;
      furthest = {
        x: x + direction.x * radius,
        y: y + direction.y * radius,
      };
    }
    return furthest;
  });
}

/** The outline part of the way between two others. */
export function mixOutlines(from: Outline, to: Outline, share: number) {
  return to.map((point, index) => {
    const start = from[index] ?? point;
    return {
      x: start.x + (point.x - start.x) * share,
      y: start.y + (point.y - start.y) * share,
    };
  });
}

/** The middle and size of the box around some points. */
export function getBounds(points: Point[]) {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  return {
    height: bottom - top,
    width: right - left,
    x: (left + right) / 2,
    y: (top + bottom) / 2,
  };
}

function getFurthest(corners: Point[], direction: Point): Point {
  let furthest: Point = { x: 0, y: 0 };
  let reach = Number.NEGATIVE_INFINITY;
  for (const corner of corners) {
    const distance = corner.x * direction.x + corner.y * direction.y;
    if (distance <= reach) continue;
    furthest = corner;
    reach = distance;
  }
  return furthest;
}
