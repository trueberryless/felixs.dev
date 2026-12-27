const MEDIA = "canvas, img, svg, video";
/** Text for screen readers is squeezed into a pixel. */
const MIN_SIZE = 2;
/** Fonts place letters up to this far off the middle of their line. */
const LINE_SLACK = 4;

/** What an element shows, leaving out labels that float beside it. */
export function getContentKind(element: Element): "icon" | "nothing" | "text" {
  const own = element.getBoundingClientRect();
  const hasText = getTextNodes(element).some((text) =>
    getTextRects(text).some((rect) => isInside(rect, own))
  );
  if (hasText) return "text";
  return element.querySelector(MEDIA) ? "icon" : "nothing";
}

/**
 * The box around the words and pictures in an element, which is often
 * smaller than the element itself, like a title in a wide row.
 */
export function getContentBox(element: Element): DOMRect {
  const own = element.getBoundingClientRect();
  const boxes = [
    ...getTextNodes(element).flatMap((text) => getLineBoxes(text)),
    ...[...element.querySelectorAll(MEDIA)]
      .filter(isShown)
      .map((media) => media.getBoundingClientRect())
      .filter(isVisible),
  ].filter((box) => isInside(box, own));
  if (boxes.length === 0) return own;

  // Text that is cut off with an ellipsis reaches further than it shows.
  const left = Math.max(own.left, Math.min(...boxes.map((box) => box.left)));
  const right = Math.min(own.right, Math.max(...boxes.map((box) => box.right)));
  const top = Math.max(own.top, Math.min(...boxes.map((box) => box.top)));
  const bottom = Math.min(
    own.bottom,
    Math.max(...boxes.map((box) => box.bottom))
  );
  return own.height - (bottom - top) < LINE_SLACK
    ? new DOMRect(left, own.top, right - left, own.height)
    : new DOMRect(left, top, right - left, bottom - top);
}

function getTextNodes(element: Element): Text[] {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) {
    const text = walker.currentNode as Text;
    if (text.data.trim() && text.parentElement && isShown(text.parentElement))
      nodes.push(text);
  }
  return nodes;
}

function getTextRects(text: Text): DOMRect[] {
  const parent = text.parentElement?.getBoundingClientRect();
  if (!parent || !isVisible(parent)) return [];
  const range = document.createRange();
  range.selectNodeContents(text);
  return [...range.getClientRects()].filter(isVisible);
}

/** The lines of a text, as tall as the space the font leaves for them. */
function getLineBoxes(text: Text): DOMRect[] {
  const rects = getTextRects(text);
  if (rects.length === 0 || !text.parentElement) return rects;
  const { lineHeight } = getComputedStyle(text.parentElement);
  return rects.map(({ height, width, x, y }) => {
    const extra = (Number.parseFloat(lineHeight) || height) - height;
    return new DOMRect(x, y - extra / 2, width, height + extra);
  });
}

/** Leaves out parts that wait to fade in, like the full name in the header. */
function isShown(element: Element) {
  return element.checkVisibility({
    opacityProperty: true,
    visibilityProperty: true,
  });
}

function isInside(box: DOMRect, outer: DOMRect) {
  const middle = box.top + box.height / 2;
  return (
    middle > outer.top &&
    middle < outer.bottom &&
    box.left < outer.right &&
    box.right > outer.left
  );
}

function isVisible({ height, width }: DOMRect) {
  return height >= MIN_SIZE && width >= MIN_SIZE;
}
