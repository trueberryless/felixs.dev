import type { Point } from "@/lib/dot-outline";

// Nobody wants a pip on the line they are reading, so one only appears
// where nothing is.
const ROOM = 28;
const TAKEN =
  "a, button, canvas, iframe, img, input, label, picture, svg, textarea, video, .cloud-sheet, [data-dot], [role='button']";

/**
 * Whether nothing but sky is around a point on screen. Other Pips count too,
 * unless they may fly through.
 */
export function isFreeSpot({ x, y }: Point, mayHavePips = false): boolean {
  if (x < ROOM || y < ROOM || x > innerWidth - ROOM || y > innerHeight - ROOM)
    return false;
  const around = Array.from({ length: 8 }, (_, index) => {
    const angle = (index / 8) * 2 * Math.PI;
    return { x: x + Math.cos(angle) * ROOM, y: y + Math.sin(angle) * ROOM };
  });
  return [{ x, y }, ...around].every((point) => {
    const element = document
      .elementsFromPoint(point.x, point.y)
      .find((hit) => !mayHavePips || !hit.closest(".pips-ground"));
    return element && !element.closest(TAKEN) && !isOnText(element, { x, y });
  });
}

function isOnText(element: Element, { x, y }: Point) {
  const range = document.createRange();
  return [...element.childNodes].some((node) => {
    if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim())
      return false;
    range.selectNodeContents(node);
    return [...range.getClientRects()].some(
      ({ bottom, left, right, top }) =>
        x > left - ROOM &&
        x < right + ROOM &&
        y > top - ROOM &&
        y < bottom + ROOM
    );
  });
}
