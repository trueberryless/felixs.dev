import { actorDid } from "./const";

export const WEBRING_SPACE = "https://webring.space";
export const DIAL_SIZE = 440;

const SITE_URL = "https://felixs.dev/";
const DIAL_EDGE = 214;
const RING_GAP = 10;
const RING_THICKNESS = [76, 62, 50];
const BOTTOM_GAP = 14;
export const NAME_FONT_SIZE = 14;
export const LABEL_FONT_SIZE = 17;

export const webrings = [
  { name: "Astro", owner: actorDid, rkey: "3n4uttliouc2a" },
  { name: "ATproto", owner: actorDid, rkey: "3n4wy57qzgp25" },
].map(getWebringLinks);

export function getWebringLinks(ring: Webring): WebringLinks {
  const { name, owner, rkey } = ring;
  const go = `${WEBRING_SPACE}/go/${owner}/${rkey}`;
  const from = `?from=${encodeURIComponent(SITE_URL)}`;

  return {
    home: `${WEBRING_SPACE}/ring/${owner}/${rkey}`,
    name,
    next: `${go}/next${from}`,
    prev: `${go}/prev${from}`,
  };
}

// Angles run clockwise from three o'clock, as in SVG.
export function getWebringDial(rings: WebringLinks[]): WebringDial {
  const center = DIAL_SIZE / 2;
  const thickness =
    RING_THICKNESS[rings.length - 1] ?? RING_THICKNESS.at(-1) ?? 50;

  const layouts = rings.map((ring, index) => {
    const radius = DIAL_EDGE - thickness / 2 - index * (thickness + RING_GAP);
    const cap = toDegrees(thickness / 2 / radius);
    const nameWidth = ring.name.length * NAME_FONT_SIZE * 0.78 + 28;
    const top = toDegrees(nameWidth / 2 / radius) + cap;
    const bottom = toDegrees(BOTTOM_GAP / 2 / radius) + cap;

    return {
      home: ring.home,
      name: ring.name,
      namePath: getArcPath(center, radius - NAME_FONT_SIZE * 0.35, 200, 340),
      nameWidth,
      next: {
        arrow: getPoint(center, radius, 0),
        focus: getPillPath(
          center,
          radius,
          thickness + 10,
          270 + top,
          450 - bottom
        ),
        href: ring.next,
        label: getArcPath(center, radius - LABEL_FONT_SIZE * 0.35, 285, 365),
        shape: getPillPath(center, radius, thickness, 270 + top, 450 - bottom),
        sweep: getArcPath(center, radius, 270 + top, 450 - bottom),
      },
      prev: {
        arrow: getPoint(center, radius, 180),
        focus: getPillPath(
          center,
          radius,
          thickness + 10,
          90 + bottom,
          270 - top
        ),
        href: ring.prev,
        label: getArcPath(center, radius - LABEL_FONT_SIZE * 0.35, 175, 255),
        shape: getPillPath(center, radius, thickness, 90 + bottom, 270 - top),
        sweep: getArcPath(center, radius, 270 - top, 90 + bottom, false),
      },
      radius,
    };
  });

  const inner = DIAL_EDGE - rings.length * (thickness + RING_GAP);

  return { center, inner, rings: layouts, thickness };
}

function getPillPath(
  center: number,
  radius: number,
  thickness: number,
  start: number,
  end: number
) {
  const half = thickness / 2;
  const outer = radius + half;
  const inner = radius - half;
  const large = end - start > 180 ? 1 : 0;
  const [os, oe, ie, is] = [
    getPoint(center, outer, start),
    getPoint(center, outer, end),
    getPoint(center, inner, end),
    getPoint(center, inner, start),
  ];

  return [
    `M ${os.x} ${os.y}`,
    `A ${outer} ${outer} 0 ${large} 1 ${oe.x} ${oe.y}`,
    `A ${half} ${half} 0 0 1 ${ie.x} ${ie.y}`,
    `A ${inner} ${inner} 0 ${large} 0 ${is.x} ${is.y}`,
    `A ${half} ${half} 0 0 1 ${os.x} ${os.y}`,
    "Z",
  ].join(" ");
}

function getArcPath(
  center: number,
  radius: number,
  start: number,
  end: number,
  clockwise = true
) {
  const from = getPoint(center, radius, start);
  const to = getPoint(center, radius, end);
  const large = Math.abs(end - start) > 180 ? 1 : 0;

  return `M ${from.x} ${from.y} A ${radius} ${radius} 0 ${large} ${clockwise ? 1 : 0} ${to.x} ${to.y}`;
}

function getPoint(center: number, radius: number, angle: number): Point {
  const radians = (angle * Math.PI) / 180;

  return {
    x: round(center + radius * Math.cos(radians)),
    y: round(center + radius * Math.sin(radians)),
  };
}

function toDegrees(radians: number) {
  return (radians * 180) / Math.PI;
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}

interface Webring {
  name: string;
  owner: string;
  rkey: string;
}

interface WebringLinks {
  home: string;
  name: string;
  next: string;
  prev: string;
}

interface Point {
  x: number;
  y: number;
}

interface WebringDial {
  center: number;
  inner: number;
  rings: {
    home: string;
    name: string;
    namePath: string;
    nameWidth: number;
    next: WebringStep;
    prev: WebringStep;
    radius: number;
  }[];
  thickness: number;
}

interface WebringStep {
  arrow: Point;
  focus: string;
  href: string;
  label: string;
  shape: string;
  sweep: string;
}
