import type { Point } from "./dot-outline";

/** Farther than this is far enough. */
const FAR = 170;
/** This close to a line through two others looks lined up. */
const LINE_WIDTH = 26;
const LINE_COST = 70;

/**
 * Picks where someone new fits best among others: far from everyone and not in
 * line with two of them, so a group looks scattered instead of sorted.
 */
export function pickOpenSpot(
  spots: Point[],
  others: Point[],
  random: () => number = Math.random
): Point | undefined {
  let best: Point | undefined;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const spot of spots) {
    const nearest = Math.min(
      FAR,
      ...others.map(({ x, y }) => Math.hypot(spot.x - x, spot.y - y))
    );
    const score =
      nearest - countLines(spot, others) * LINE_COST + random() * 30;
    if (score <= bestScore) continue;
    best = spot;
    bestScore = score;
  }
  return best;
}

function countLines(spot: Point, others: Point[]) {
  let count = 0;
  for (const [index, a] of others.entries()) {
    for (const b of others.slice(index + 1)) {
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (length < 1) continue;
      const area = Math.abs(
        (b.x - a.x) * (spot.y - a.y) - (b.y - a.y) * (spot.x - a.x)
      );
      if (area / length < LINE_WIDTH) count++;
    }
  }
  return count;
}
