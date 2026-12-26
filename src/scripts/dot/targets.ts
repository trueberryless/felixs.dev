import { type Outline, getBounds, getHullOutline } from "@/lib/dot-outline";
import { type Look, MARGINS } from "@/lib/dot-shape";

import { getContentBox, getContentKind } from "./content";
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
/** Friends are as dark as the dot, which turns light and small on them. */
const FRIEND = ".friend-body";
const PETTING_SIZE = 10;
/** Targets to cover whole, although their content is smaller. */
const FILLED = "[data-dot='fill']";

const DOT_SIZE = 14;
const CARET_WIDTH = 2;
const BARE_RADIUS = 12;
/** For parts of a chart, which are thin and have no words or icon. */
const PART_RADIUS = 4;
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
  look: "text",
  radius: DOT_SIZE / 2,
  size: DOT_SIZE,
};

/** Finds what the pointer is over and what the dot becomes there. */
export function findTarget(hit: Element | null): DotTarget {
  const element = getInteractive(hit);
  if (!element) {
    const text = hit?.closest(READING_TEXT);
    return text ? getCaret(text) : RESTING_TARGET;
  }
  if (element.matches(":disabled, [aria-disabled='true']"))
    return RESTING_TARGET;
  if (element.matches(FULL_STOP))
    return { ...RESTING_TARGET, element, kind: "stop" };
  if (element.matches(FRIEND))
    return {
      ...RESTING_TARGET,
      element,
      isInverted: true,
      radius: PETTING_SIZE / 2,
      size: PETTING_SIZE,
    };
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

  const look = getLook(element, box);
  return {
    element,
    isInverted: element.getAttribute("aria-pressed") === "true",
    kind: "wrap",
    look,
    radius: getRadius(element, box, look),
    size: DOT_SIZE,
  };
}

/** Where the dot goes and how big it gets for a target. */
export function getShape(
  { element, kind, look, radius, size, solid }: DotTarget,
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
    const box = getHoveredBox(element, look, pointer);
    const margin = MARGINS[look];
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

function getInteractive(hit: Element | null) {
  const element = hit?.closest(INTERACTIVE);
  // Radio buttons and checkboxes hide behind the label that shows them.
  return element?.matches("[type='checkbox'], [type='radio']")
    ? (element.closest("label") ?? element)
    : element;
}

/** The part of a target that draws a box around it, if there is one. */
function getSurface(element: Element, box: DOMRect): Element | undefined {
  const covering = [...element.children].filter(
    (child) =>
      !child.matches("input") &&
      Math.abs(child.clientHeight - box.height) < 4 &&
      Math.abs(child.clientWidth - box.width) < 4
  );
  return [element, ...covering].find((candidate) => {
    const style = getComputedStyle(candidate);
    const isFilled =
      style.backgroundColor !== "transparent" &&
      !/(?:,|\/) ?0\)$/.test(style.backgroundColor);
    const isShaped =
      Number.parseFloat(style.borderTopLeftRadius) > 0 &&
      Number.parseFloat(style.paddingLeft) > 0;
    return isFilled || isShaped || Number.parseFloat(style.borderTopWidth) > 0;
  });
}

function getLook(element: Element, box: DOMRect): Look {
  if (element instanceof SVGElement) return "graphic";
  if (element.matches(FILLED) || getSurface(element, box)) return "surface";
  const content = getContentKind(element);
  return content === "nothing" ? "surface" : content;
}

function getRadius(element: Element, box: DOMRect, look: Look): number {
  if (look === "graphic") {
    return element instanceof SVGRectElement
      ? element.rx.baseVal.value + MARGINS.graphic.x
      : box.height;
  }
  if (look !== "surface") return BARE_RADIUS;
  const surface = getSurface(element, box);
  const { borderTopLeftRadius } = getComputedStyle(surface ?? element);
  return Number.parseFloat(borderTopLeftRadius) || (surface ? 0 : PART_RADIUS);
}

function getHoveredBox(
  element: Element,
  look: Look,
  pointer: { y: number }
): DOMRect {
  // Chart parts carry labels and hit areas, but the circle is what shows.
  const circle =
    element instanceof SVGElement ? element.querySelector("circle") : null;
  if (circle) return circle.getBoundingClientRect();
  const isInline = getComputedStyle(element).display === "inline";
  return look === "surface" || look === "graphic" || isInline
    ? getHoveredLine(element, pointer)
    : getContentBox(element);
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
