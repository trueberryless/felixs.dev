import {
  type DotIcon,
  type DotKind,
  getDiscSize,
  getDotKind,
} from "@/lib/dot-shape";

const INTERACTIVE = [
  "a[href]",
  "button",
  "input",
  "label",
  "summary",
  "textarea",
  "[role='button']",
].join(", ");
// Chart parts that answer to the pointer without being controls.
const READABLE = [
  ".area-point",
  ".bubble-group",
  ".career-row",
  ".ms-clock-wedge",
  ".ms-current-column",
  ".radar-point",
  ".uses-year-item",
].join(", ");
const TEXT_FIELD =
  "textarea, input:not([type='button'], [type='checkbox'], [type='radio'], [type='range'], [type='submit'])";
const READING_TEXT =
  ".post-body :is(p, li, h2, h3, h4, blockquote, pre), .post-footnotes p";
// Parts whose role and size alone don't say what they do.
const SPECIAL: [string, DotIcon][] = [
  [".post-lightbox", "close"],
  [".post-zoom", "zoom"],
  [".post-gif", "play"],
];

const DOT_SIZE = 14;
const RING_SIZE = 30;
const LINE_HEIGHT = 3;
const WRAP_MARGIN = { x: 9, y: 5 };
// Controls this tall bring their own room and often sit close together.
const ROOMY_HEIGHT = 28;
const TIGHT_MARGIN = { x: 2, y: 2 };
/** How far a wrapped shape leans towards the pointer. */
const LEAN = 0.07;

export interface DotTarget {
  element: Element | undefined;
  icon?: DotIcon | undefined;
  /** Drawn in the page's colour, on parts filled with the text colour. */
  isInverted: boolean;
  kind: DotKind;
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
  radius: DOT_SIZE / 2,
  size: DOT_SIZE,
};

/** Finds what the pointer is over and what the dot becomes there. */
export function findTarget(hit: Element | null): DotTarget {
  if (!hit) return RESTING_TARGET;

  for (const [selector, icon] of SPECIAL) {
    const element = hit.closest(selector);
    if (element)
      return { ...RESTING_TARGET, element, icon, kind: "disc", size: 40 };
  }

  const element = hit.closest(INTERACTIVE) ?? hit.closest(READABLE);
  if (!element) {
    const text = hit.closest(READING_TEXT);
    return text ? getCaret(text) : RESTING_TARGET;
  }
  if (element.matches(":disabled, [aria-disabled='true']"))
    return RESTING_TARGET;
  if (element.matches(TEXT_FIELD)) return getCaret(element);

  const box = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  const isLink = element instanceof HTMLAnchorElement;
  const { icon, kind } = getDotKind({
    height: box.height,
    isButtonPill: element.classList.contains("button"),
    isExternal: isLink && element.origin !== location.origin,
    isGraphic: element instanceof SVGElement,
    isInline: style.display === "inline",
    isLink,
    isTextField: false,
    width: box.width,
  });
  return {
    element,
    icon,
    isInverted:
      kind === "wrap" && element.getAttribute("aria-pressed") === "true",
    kind,
    radius: Number.parseFloat(style.borderTopLeftRadius) || 8,
    size: getSize(kind, box),
  };
}

/** Where the dot goes and how big it gets for a target. */
export function getShape(
  target: DotTarget,
  pointer: { x: number; y: number }
): DotShape {
  const { element, kind, radius, size } = target;
  if (element && kind === "wrap") {
    const box = element.getBoundingClientRect();
    const margin = box.height < ROOMY_HEIGHT ? WRAP_MARGIN : TIGHT_MARGIN;
    const width = box.width + margin.x * 2;
    const height = box.height + margin.y * 2;
    return {
      height,
      radius: Math.min(radius + margin.y, width / 2, height / 2),
      width,
      ...leanTo(box, pointer),
    };
  }
  if (element && kind === "line") {
    const box = getLineBox(element, pointer);
    return {
      height: LINE_HEIGHT,
      radius: LINE_HEIGHT / 2,
      width: box.width,
      x: box.left + box.width / 2,
      y: box.bottom,
    };
  }
  if (kind === "caret") {
    return { height: size, radius: 1.5, width: 3, ...pointer };
  }
  return { height: size, radius: size / 2, width: size, ...pointer };
}

function getSize(kind: DotKind, box: DOMRect) {
  if (kind === "disc") return getDiscSize(box);
  if (kind === "ring") return RING_SIZE;
  return kind === "inside" ? 0 : DOT_SIZE;
}

function getCaret(element: Element): DotTarget {
  const fontSize = Number.parseFloat(getComputedStyle(element).fontSize);
  return { ...RESTING_TARGET, element, kind: "caret", size: fontSize * 1.35 };
}

function leanTo(box: DOMRect, pointer: { x: number; y: number }) {
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  return { x: x + (pointer.x - x) * LEAN, y: y + (pointer.y - y) * LEAN };
}

// A link broken over several lines is underlined where the pointer is.
function getLineBox(element: Element, pointer: { y: number }): DOMRect {
  const lines = [...element.getClientRects()].filter(({ width }) => width > 1);
  return (
    lines.find(({ bottom, top }) => pointer.y >= top && pointer.y <= bottom) ??
    lines[0] ??
    element.getBoundingClientRect()
  );
}
