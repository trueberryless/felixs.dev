import { type Look, getMargin } from "@/lib/dot-shape";

const INTERACTIVE = [
  "a[href]",
  "button",
  "input",
  "label",
  "summary",
  "textarea",
  "[role='button']",
].join(", ");
const TEXT_FIELD =
  "textarea, input:not([type='button'], [type='checkbox'], [type='radio'], [type='range'], [type='submit'])";
const READING_TEXT =
  ".post-body :is(p, li, h2, h3, h4, blockquote, pre), .post-footnotes p";
const FULL_STOP = "[data-name-dot]";
/** Books, icons and posts that answer to the pointer with their own motion. */
const REACTS = "[data-reacts]";

const DOT_SIZE = 14;
const CARET_WIDTH = 2;
const BARE_RADIUS = 12;
/** The share of the screen above which a target counts as its background. */
const BACKDROP_SHARE = 0.6;

type DotKind = "caret" | "dot" | "stop" | "wrap";

export interface DotTarget {
  element: Element | undefined;
  /** Drawn in the page's colour, on parts filled with the text colour. */
  isInverted: boolean;
  kind: DotKind;
  look: Look;
  radius: number;
  size: number;
}

export interface DotShape {
  height: number;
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
  if (element.matches(REACTS)) return { ...RESTING_TARGET, element };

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
  };
}

/** Where the dot goes and how big it gets for a target. */
export function getShape(
  { element, kind, look, radius, size }: DotTarget,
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
  if (element && kind === "wrap") {
    const box = getHoveredBox(element, pointer);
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

// A link broken over several lines is wrapped where the pointer is.
function getHoveredBox(element: Element, { y }: { y: number }): DOMRect {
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
