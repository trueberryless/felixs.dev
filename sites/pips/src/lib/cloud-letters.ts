import { createRandom } from "./world";

interface Puff {
  radius: number;
  x: number;
  y: number;
}

export interface CloudLetter {
  height: number;
  puffs: Puff[];
  width: number;
}

/** Straight from one point to another. */
type Line = [x1: number, y1: number, x2: number, y2: number];
/** Around a middle, from one angle to another in degrees, clockwise. */
type Arc = [
  x: number,
  y: number,
  radiusX: number,
  radiusY: number,
  from: number,
  to: number,
];
type Stroke = Line | Arc;

// Letters as single strokes, 100 from the top of a capital to the ground.
const ARCH: Stroke = [28, 64, 22, 24, 180, 360];
const GLYPHS: Record<string, { strokes: Stroke[]; width: number }> = {
  "0": { strokes: [[34, 50, 28, 50, 0, 360]], width: 68 },
  "4": {
    strokes: [
      [44, 0, 6, 66],
      [6, 66, 62, 66],
      [46, 34, 46, 100],
    ],
    width: 66,
  },
  B: {
    strokes: [
      [6, 0, 6, 100],
      [6, 24, 40, 24, -90, 90],
      [6, 74, 46, 26, -90, 90],
    ],
    width: 54,
  },
  E: {
    strokes: [
      [6, 0, 6, 100],
      [6, 0, 50, 0],
      [6, 49, 44, 49],
      [6, 100, 50, 100],
    ],
    width: 54,
  },
  F: {
    strokes: [
      [6, 0, 6, 100],
      [6, 0, 52, 0],
      [6, 47, 44, 47],
    ],
    width: 54,
  },
  M: {
    strokes: [
      [6, 0, 6, 100],
      [6, 0, 40, 62],
      [40, 62, 74, 0],
      [74, 0, 74, 100],
    ],
    width: 80,
  },
  O: { strokes: [[44, 50, 40, 50, 0, 360]], width: 88 },
  R: {
    strokes: [
      [6, 0, 6, 100],
      [6, 26, 42, 26, -90, 90],
      [14, 52, 52, 100],
    ],
    width: 58,
  },
  S: {
    strokes: [
      [30, 26, 24, 26, -35, -270],
      [30, 76, 26, 24, -90, 150],
    ],
    width: 58,
  },
  U: {
    strokes: [
      [6, 0, 6, 64],
      [36, 64, 30, 36, 180, 0],
      [66, 64, 66, 0],
    ],
    width: 72,
  },
  c: { strokes: [[32, 70, 26, 30, -42, -318]], width: 54 },
  d: {
    strokes: [
      [30, 70, 24, 30, 0, 360],
      [55, 0, 55, 100],
    ],
    width: 60,
  },
  e: {
    strokes: [
      [8, 68, 56, 68],
      [32, 70, 26, 30, 0, -318],
    ],
    width: 60,
  },
  f: {
    strokes: [
      [38, 20, 20, 20, -40, -180],
      [18, 20, 18, 100],
      [4, 46, 38, 46],
    ],
    width: 42,
  },
  g: {
    strokes: [
      [30, 70, 24, 30, 0, 360],
      [55, 42, 55, 108],
      [31, 108, 24, 20, 0, 150],
    ],
    width: 60,
  },
  h: { strokes: [[6, 0, 6, 100], ARCH, [50, 64, 50, 100]], width: 56 },
  i: {
    strokes: [
      [6, 44, 6, 100],
      [6, 12, 6, 13],
    ],
    width: 12,
  },
  k: {
    strokes: [
      [6, 0, 6, 100],
      [44, 42, 12, 70],
      [16, 68, 48, 100],
    ],
    width: 52,
  },
  l: { strokes: [[6, 0, 6, 100]], width: 12 },
  n: { strokes: [[6, 42, 6, 100], ARCH, [50, 64, 50, 100]], width: 56 },
  m: {
    strokes: [
      [6, 42, 6, 100],
      [26, 62, 20, 22, 180, 360],
      [46, 62, 46, 100],
      [66, 62, 20, 22, 180, 360],
      [86, 62, 86, 100],
    ],
    width: 92,
  },
  o: { strokes: [[31, 70, 27, 30, 0, 360]], width: 62 },
  p: {
    strokes: [
      [6, 42, 6, 128],
      [31, 70, 24, 29, 0, 360],
    ],
    width: 60,
  },
  r: {
    strokes: [
      [6, 42, 6, 100],
      [27, 66, 21, 24, 180, 305],
    ],
    width: 40,
  },
  s: {
    strokes: [
      [27, 55, 18, 14, -30, -270],
      [27, 85, 20, 15, -90, 150],
    ],
    width: 50,
  },
  t: {
    strokes: [
      [16, 14, 16, 84],
      [30, 84, 14, 16, 180, 70],
      [3, 44, 34, 44],
    ],
    width: 42,
  },
  u: {
    strokes: [
      [6, 42, 6, 76],
      [28, 76, 22, 24, 180, 0],
      [50, 42, 50, 100],
    ],
    width: 56,
  },
  v: {
    strokes: [
      [5, 42, 27, 100],
      [27, 100, 49, 42],
    ],
    width: 54,
  },
  x: {
    strokes: [
      [6, 42, 50, 100],
      [50, 42, 6, 100],
    ],
    width: 56,
  },
};

const PUFF_GAP = 9.5;
const PUFF_RADIUS = 9.6;
const MARGIN = 18;

/** A letter made of cloud puffs, strung along its strokes. */
export function getCloudLetter(
  letter: string,
  seed: number
): CloudLetter | undefined {
  const glyph = GLYPHS[letter];
  if (!glyph) return undefined;
  const random = createRandom(seed + 11);
  const puffs = glyph.strokes.flatMap((stroke) => {
    const count = Math.max(1, Math.round(getLength(stroke) / PUFF_GAP));
    return Array.from({ length: count + 1 }, (_, index) => {
      const { x, y } = getPoint(stroke, index / count);
      return {
        radius: PUFF_RADIUS + (random() - 0.4) * 4.4,
        x: x + MARGIN + (random() - 0.5) * 2.6,
        y: y + MARGIN + (random() - 0.5) * 2.6,
      };
    });
  });
  return { height: 100 + MARGIN * 2, puffs, width: glyph.width + MARGIN * 2 };
}

function getLength(stroke: Stroke) {
  if (stroke.length === 4)
    return Math.hypot(stroke[2] - stroke[0], stroke[3] - stroke[1]);
  const [, , radiusX, radiusY, from, to] = stroke;
  return ((Math.abs(to - from) * Math.PI) / 180) * ((radiusX + radiusY) / 2);
}

function getPoint(stroke: Stroke, share: number) {
  if (stroke.length === 4) {
    const [x1, y1, x2, y2] = stroke;
    return { x: x1 + (x2 - x1) * share, y: y1 + (y2 - y1) * share };
  }
  const [x, y, radiusX, radiusY, from, to] = stroke;
  const angle = ((from + (to - from) * share) * Math.PI) / 180;
  return { x: x + Math.cos(angle) * radiusX, y: y + Math.sin(angle) * radiusY };
}
