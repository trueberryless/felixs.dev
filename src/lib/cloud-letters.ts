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
  F: {
    strokes: [
      [6, 0, 6, 100],
      [6, 0, 52, 0],
      [6, 47, 44, 47],
    ],
    width: 54,
  },
  S: {
    strokes: [
      [30, 26, 24, 26, -35, -270],
      [30, 76, 26, 24, -90, 150],
    ],
    width: 58,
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
  h: { strokes: [[6, 0, 6, 100], ARCH, [50, 64, 50, 100]], width: 56 },
  i: {
    strokes: [
      [6, 44, 6, 100],
      [6, 12, 6, 13],
    ],
    width: 12,
  },
  l: { strokes: [[6, 0, 6, 100]], width: 12 },
  n: { strokes: [[6, 42, 6, 100], ARCH, [50, 64, 50, 100]], width: 56 },
  r: {
    strokes: [
      [6, 42, 6, 100],
      [27, 66, 21, 24, 180, 305],
    ],
    width: 40,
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
