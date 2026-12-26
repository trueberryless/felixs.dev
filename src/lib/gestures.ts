import { type Point, getBounds } from "./dot-outline";

const SMALLEST = 44;
const BIGGEST = 460;
/** A bit less than a full turn, since nobody closes a circle perfectly. */
const FULL_TURN = 2 * Math.PI * 0.86;

/** The middle and size of a circle drawn by hand, if the path is one. */
export function findLoop(
  path: Point[]
): { size: number; x: number; y: number } | undefined {
  const first = path[0];
  const last = path.at(-1);
  if (!first || !last || path.length < 10) return undefined;
  const { height, width, x, y } = getBounds(path);
  const size = Math.max(height, width);
  if (size < SMALLEST || size > BIGGEST) return undefined;
  if (Math.min(height, width) < size * 0.45) return undefined;
  if (Math.hypot(last.x - first.x, last.y - first.y) > size * 0.5)
    return undefined;

  let turned = 0;
  for (const [index, point] of path.entries()) {
    const next = path[index + 1];
    if (!next) break;
    const from = Math.atan2(point.y - y, point.x - x);
    const to = Math.atan2(next.y - y, next.x - x);
    turned += Math.atan2(Math.sin(to - from), Math.cos(to - from));
  }
  return Math.abs(turned) >= FULL_TURN ? { size, x, y } : undefined;
}
