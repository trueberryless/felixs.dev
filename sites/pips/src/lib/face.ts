/** An eye as a curve: start, bend and end, around its middle. */
type Eye = [number, number, number, number, number, number];

export type Mood =
  | "asleep"
  | "awake"
  | "blink"
  | "dizzy"
  | "happy"
  | "surprised"
  | "wink";

export interface Face {
  left: Eye;
  right: Eye;
  /** How thick the eyes are. */
  width: number;
}

// Long eyes are arches with both ends together, so they open into a smile.
const LONG: Eye = [-0.01, 5.5, 0, -16.5, 0.01, 5.5];
const WIDE: Eye = [-0.01, 7, 0, -21, 0.01, 7];
const FLAT: Eye = [-2.6, 1, 0, 1.4, 2.6, 1];
const SMILING: Eye = [-4.4, 2.4, 0, -6.4, 4.4, 2.4];
const SLEEPING: Eye = [-4.2, 1, 0, 5.4, 4.2, 1];

const FACES: Record<Mood, Face> = {
  asleep: { left: SLEEPING, right: SLEEPING, width: 2.8 },
  awake: { left: LONG, right: LONG, width: 5.6 },
  blink: { left: FLAT, right: FLAT, width: 3 },
  dizzy: {
    left: [-3.6, -3.6, 0, 0, 3.6, 3.6],
    right: [3.6, -3.6, 0, 0, -3.6, 3.6],
    width: 3.4,
  },
  happy: { left: SMILING, right: SMILING, width: 3.8 },
  surprised: { left: WIDE, right: WIDE, width: 7 },
  wink: { left: LONG, right: SMILING, width: 4.8 },
};

export function getFace(mood: Mood): Face {
  return FACES[mood];
}

/** The face part of the way between two others, so eyes morph. */
export function mixFaces(from: Face, to: Face, share: number): Face {
  const mix = (a: number, b: number) => a + (b - a) * share;
  const mixEye = (a: Eye, b: Eye) =>
    a.map((value, index) => mix(value, b[index] ?? value)) as Eye;
  return {
    left: mixEye(from.left, to.left),
    right: mixEye(from.right, to.right),
    width: mix(from.width, to.width),
  };
}

export function getEyePath(eye: Eye, x: number, y: number): string {
  const [ax, ay, bx, by, cx, cy] = eye.map((value, index) =>
    (value + (index % 2 === 0 ? x : y)).toFixed(2)
  );
  return `M${ax} ${ay}Q${bx} ${by} ${cx} ${cy}`;
}
