export interface Spot {
  x: number;
  y: number;
}

export interface Sweep {
  keyframes: Keyframe[];
  /** When the dot passes each spot, as a share of the whole way. */
  passedAt: number[];
}

const STEPS = 60;
const LONGEST_STRETCH = 1.4;

/**
 * One smooth movement along lines of spots, ending on the last spot. The dot
 * speeds up and slows down once over the whole way, however many lines it has.
 */
export function getSweep(lines: Spot[][], end: Spot): Sweep {
  const path = [...lines.flat(), end];
  const reached = [0];
  for (const [index, spot] of path.entries()) {
    const previous = path[index - 1];
    if (!previous) continue;
    reached.push(
      reached[index - 1]! + Math.hypot(spot.x - previous.x, spot.y - previous.y)
    );
  }
  const length = reached.at(-1) || 1;
  const shares = reached.map((distance) => distance / length);

  const keyframes = Array.from({ length: STEPS + 1 }, (_, step) => {
    const time = step / STEPS;
    const at = getSpotAt(path, shares, ease(time));
    const speed = Math.sin(Math.PI * time);
    const long = 1 + (LONGEST_STRETCH - 1) * speed;
    return {
      offset: time,
      transform: `translate(${(at.x - end.x).toFixed(2)}px, ${(at.y - end.y).toFixed(2)}px) scale(${long.toFixed(3)}, ${(1 / long).toFixed(3)})`,
    };
  });

  return { keyframes, passedAt: shares.slice(0, -1).map(unease) };
}

function getSpotAt(path: Spot[], shares: number[], share: number): Spot {
  const next = shares.findIndex((value) => value >= share);
  const to = path[next === -1 ? path.length - 1 : next]!;
  const from = path[next - 1];
  if (!from) return to;
  const start = shares[next - 1]!;
  const progress = (share - start) / (shares[next]! - start || 1);
  return {
    x: from.x + (to.x - from.x) * progress,
    y: from.y + (to.y - from.y) * progress,
  };
}

function ease(time: number) {
  return (1 - Math.cos(Math.PI * time)) / 2;
}

function unease(share: number) {
  return Math.acos(1 - 2 * share) / Math.PI;
}
