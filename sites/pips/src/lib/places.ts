const TRIES = 25;
/** From here on, more distance to the others makes no difference. */
const FAR = 170;

/**
 * A place on a meadow between two edges, close to a wish and rather far from
 * everyone who is there already.
 */
export function findPlace(
  { from, to }: { from: number; to: number },
  wish: number,
  taken: number[],
  random: () => number = Math.random
): number {
  const step = (to - from) / (TRIES - 1);
  const places = Array.from({ length: TRIES }, (_, index) => {
    // A little off the grid, so nobody ever stands in line.
    const place = from + step * (index + (random() - 0.5) * 0.7);
    return Math.max(from, Math.min(to, place));
  });
  const getCost = (place: number) => {
    const nearest = Math.min(
      FAR,
      ...taken.map((other) => Math.abs(other - place))
    );
    return Math.abs(place - wish) * 0.35 - nearest * 5;
  };
  return places.toSorted((a, b) => getCost(a) - getCost(b))[0] ?? wish;
}

/** How much air there is for each of some Pips next to each other. */
export function getAir(width: number, count: number, size: number): number {
  return Math.max(4, Math.min(44, (width * 0.68) / Math.max(1, count) - size));
}

/**
 * Moves wishes apart until there is a gap between all of them, as little as
 * possible and without leaving the meadow.
 */
export function spaceOut(
  wishes: number[],
  gap: number,
  { from, to }: { from: number; to: number }
): number[] {
  const order = wishes
    .map((_, index) => index)
    .toSorted((a, b) => (wishes[a] ?? 0) - (wishes[b] ?? 0) || a - b);
  const sorted = order.map((index) => wishes[index] ?? 0);
  const right = pushRight(sorted, gap, from);
  const left = pushLeft(sorted, gap, to);
  // Halfway between both, so a group stays where it was as a whole.
  const middle = right.map((x, index) => (x + (left[index] ?? x)) / 2);
  const inside = pushRight(pushLeft(middle, gap, to), gap, from);
  const spaced = [...wishes];
  for (const [index, x] of inside.entries()) spaced[order[index] ?? 0] = x;
  return spaced;
}

function pushRight(sorted: number[], gap: number, from: number): number[] {
  let next = from;
  return sorted.map((x) => {
    const place = Math.max(x, next);
    next = place + gap;
    return place;
  });
}

function pushLeft(sorted: number[], gap: number, to: number): number[] {
  return pushRight(
    sorted.toReversed().map((x) => -x),
    gap,
    -to
  )
    .toReversed()
    .map((x) => -x);
}
