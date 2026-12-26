import { ISLANDS, type Island, createRandom } from "./world";

// The shape of a floating island, in a box 1200 wide. Things and Pips stand on
// its grass, so its height is known for every spot.

export const LAND = { height: 430, width: 1200 };
const GRASS = 168;
const STEPS = 40;
const LEFT = 14;
const WIDTH = LAND.width - LEFT * 2;

/** The top of the grass at a spot from 0 to 1, as a share of the height. */
export function getGroundLevel(island: Island, x: number): number {
  return getGrass(island, x) / LAND.height;
}

function getGrass(island: Island, x: number) {
  const seed = ISLANDS.indexOf(island) + 1;
  const edge = 1 - Math.min(1, Math.min(x, 1 - x) / 0.09);
  return (
    GRASS -
    34 * Math.sin(Math.PI * x) -
    9 * Math.sin(x * 9 + seed * 1.7) +
    34 * edge ** 2.2
  );
}

export function getLandPaths(island: Island) {
  const seed = ISLANDS.indexOf(island) + 1;
  const random = createRandom(seed * 31);
  const top = Array.from({ length: STEPS + 1 }, (_, index) => {
    const x = index / STEPS;
    return { x: LEFT + x * WIDTH, y: getGrass(island, x) };
  });
  const surface = `M${top.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`;

  // The grass hangs over the edge in round tongues of different lengths.
  const tongues = 11;
  let grass = surface;
  for (let index = tongues - 1; index >= 0; index--) {
    const middle = (index + 0.5) / tongues;
    const to = index / tongues;
    const length = 30 + random() * 34;
    const y = getGrass(island, middle) + 44;
    grass += `Q${getX((index + 1) / tongues - 0.008)} ${(y + length).toFixed(0)} ${getX(middle)} ${(y + length).toFixed(0)}`;
    grass += `Q${getX(to + 0.008)} ${(y + length).toFixed(0)} ${getX(to)} ${(getGrass(island, to) + 40).toFixed(0)}`;
  }

  // A light line on the grass, a little below the edge.
  const shine = `M${top
    .slice(4, 17)
    .map(({ x, y }) => `${x.toFixed(1)} ${(y + 17).toFixed(1)}`)
    .join("L")}`;
  return { grass: `${grass}Z`, shine };
}

/** The cloud an island rests on, as puffs along a round belly. */
export function getCushion(island: Island) {
  const random = createRandom((ISLANDS.indexOf(island) + 1) * 57);
  const count = 11;
  const puffs = Array.from({ length: count }, (_, index) => {
    const share = (index + 0.5) / count;
    const belly = Math.sin(Math.PI * share);
    return {
      radius: 52 + belly * 34 + random() * 16,
      x: LEFT + 46 + share * (WIDTH - 92),
      y: GRASS + 62 + belly * 58 + random() * 16,
    };
  });
  const middle = [0.3, 0.44, 0.58, 0.7].map((share) => ({
    radius: 74 + random() * 18,
    x: LEFT + share * WIDTH,
    y: GRASS + 128 + Math.sin(Math.PI * share) * 26,
  }));
  return [...puffs, ...middle].map(({ radius, x, y }) => ({
    radius: Math.round(radius),
    x: Math.round(x),
    y: Math.round(y),
  }));
}

function getX(share: number) {
  return (LEFT + share * WIDTH).toFixed(1);
}
