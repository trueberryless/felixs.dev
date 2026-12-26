import { type Outline, getBounds, getHullOutline } from "@/lib/dot-outline";
import { type Look, TEXT_HEIGHT, getMargin } from "@/lib/dot-shape";

import { type Solid, getCorners, getSolid } from "./solids";

const INTERACTIVE = [
  "a[href]",
  "button",
  "input",
  "label",
  "summary",
  "textarea",
  "[role='button']",
  "[data-dot]",
].join(", ");
const TEXT_FIELD =
  "textarea, input:not([type='button'], [type='checkbox'], [type='radio'], [type='range'], [type='submit'])";
const READING_TEXT =
  ".post-body :is(p, li, h2, h3, h4, blockquote, pre), .post-footnotes p";
const FULL_STOP = "[data-name-dot]";
const PLAIN = "[data-dot='rest']";

const DOT_SIZE = 14;
const CARET_WIDTH = 2;
const BARE_RADIUS = 12;
/** The share of the screen above which a target counts as its background. */
const BACKDROP_SHARE = 0.6;

type DotKind = "caret" | "dot" | "solid" | "stop" | "wrap";

export interface DotTarget {
  element: Element | undefined;
  /** Drawn in the page's colour, on parts filled with the text colour. */
  isInverted: boolean;
  kind: DotKind;
  look: Look;
  radius: number;
  size: number;
  solid?: Solid;
  /** The part of a taller click area to leave out above and below its text. */
  trim: { bottom: number; top: number };
}

export interface DotShape {
  height: number;
  outline?: Outline;
  radius: number;
  width: number;
  x: number;
  y: number;
}

export const RESTING_TARGET: DotTarget = {
  element: undefined,
  isInverted: false,
  kind: "dot",
  look: "bare",
  radius: DOT_SIZE / 2,
  size: DOT_SIZE,
  trim: { bottom: 0, top: 0 },
};

/** Finds what the pointer is over and what the dot becomes there. */
export function findTarget(hit: Element | null): DotTarget {
  const element = hit?.closest(INTERACTIVE);
  if (!element) {
    const text = hit?.closest(READING_TEXT);
    return text ? getCaret(text) : RESTING_TARGET;
  }
  if (element.matches(":disabled, [aria-disabled='true']"))
    return RESTING_TARGET;
  if (element.matches(FULL_STOP))
    return { ...RESTING_TARGET, element, kind: "stop" };
  if (element.matches(PLAIN)) return { ...RESTING_TARGET, element };
  const solid = getSolid(element);
  if (solid) return { ...RESTING_TARGET, element, kind: "solid", solid };

  const field = element.matches(TEXT_FIELD)
    ? element
    : element.querySelector(TEXT_FIELD);
  if (field) return getCaret(field);

  const box = element.getBoundingClientRect();
  if (box.width * box.height > innerWidth * innerHeight * BACKDROP_SHARE)
    return RESTING_TARGET;

  const isGraphic = element instanceof SVGElement;
  const surface = isGraphic ? undefined : getSurface(element, box);
  return {
    element,
    isInverted: element.getAttribute("aria-pressed") === "true",
    kind: "wrap",
    look: isGraphic ? "graphic" : surface === undefined ? "bare" : "surface",
    radius: surface ?? (isGraphic ? box.height : BARE_RADIUS),
    size: DOT_SIZE,
    trim: getTrim(element, box),
  };
}

/** Where the dot goes and how big it gets for a target. */
export function getShape(
  { element, kind, look, radius, size, solid, trim }: DotTarget,
  pointer: { x: number; y: number }
): DotShape {
  if (element && kind === "stop") {
    const box = element.getBoundingClientRect();
    return {
      ...getMiddle(box),
      height: box.height,
      radius: box.width / 2,
      width: box.width,
    };
  }
  if (solid) {
    const { middle, outline } = getHullOutline(getCorners(solid), solid.margin);
    const { height, width } = getBounds(outline);
    return { ...middle, height, outline, radius: BARE_RADIUS, width };
  }
  if (element && kind === "wrap") {
    const box = getHoveredBox(element, pointer, trim);
    const margin = getMargin(box, look);
    const width = box.width + margin.x * 2;
    const height = box.height + margin.y * 2;
    return {
      ...getMiddle(box),
      height,
      radius: Math.min(radius, width / 2, height / 2),
      width,
    };
  }
  if (kind === "caret")
    return { height: size, radius: 1, width: CARET_WIDTH, ...pointer };
  return { height: size, radius: size / 2, width: size, ...pointer };
}

function getCaret(element: Element): DotTarget {
  const fontSize = Number.parseFloat(getComputedStyle(element).fontSize);
  return { ...RESTING_TARGET, element, kind: "caret", size: fontSize * 1.35 };
}

/** The corner radius of the box a target draws around itself, if it has one. */
function getSurface(element: Element, box: DOMRect): number | undefined {
  const child = element.firstElementChild;
  const isWrapper =
    element.childElementCount === 1 &&
    child !== null &&
    Math.abs(child.clientHeight - box.height) < 4 &&
    Math.abs(child.clientWidth - box.width) < 4;
  for (const candidate of isWrapper ? [element, child] : [element]) {
    const style = getComputedStyle(candidate);
    const isFilled =
      style.backgroundColor !== "transparent" &&
      !/(?:,|\/) ?0\)$/.test(style.backgroundColor);
    if (isFilled || Number.parseFloat(style.borderTopWidth) > 0)
      return Number.parseFloat(style.borderTopLeftRadius) || 0;
  }
  return undefined;
}

// Small links are often taller than their text, so they are easier to hit.
function getTrim(element: Element, box: DOMRect): DotTarget["trim"] {
  const style = getComputedStyle(element);
  const bottom = Number.parseFloat(style.paddingBottom) || 0;
  const top = Number.parseFloat(style.paddingTop) || 0;
  const isPaddedAside =
    Number.parseFloat(style.paddingLeft) > 0 ||
    Number.parseFloat(style.paddingRight) > 0;
  return isPaddedAside || box.height - top - bottom >= TEXT_HEIGHT
    ? RESTING_TARGET.trim
    : { bottom, top };
}

function getHoveredBox(
  element: Element,
  pointer: { y: number },
  { bottom, top }: DotTarget["trim"]
): DOMRect {
  // Chart parts carry labels and hit areas, but the circle is what shows.
  const circle =
    element instanceof SVGElement ? element.querySelector("circle") : null;
  if (circle) return circle.getBoundingClientRect();
  const { height, width, x, y } = getHoveredLine(element, pointer);
  return new DOMRect(x, y + top, width, height - top - bottom);
}

// A link broken over several lines is wrapped where the pointer is.
function getHoveredLine(element: Element, { y }: { y: number }): DOMRect {
  const lines = [...element.getClientRects()].filter(({ width }) => width > 1);
  return (
    lines.find(({ bottom, top }) => y >= top && y <= bottom) ??
    lines[0] ??
    element.getBoundingClientRect()
  );
}

function getMiddle(box: DOMRect) {
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}
