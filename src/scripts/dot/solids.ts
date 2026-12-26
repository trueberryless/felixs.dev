import type { Point } from "@/lib/dot-outline";

// Browsers only tell the box around a turned element, so invisible markers on
// its corners tell where those are on screen.

const MARGIN = 7;
// How far an app icon's corners are rounded, as a share of its size.
const ICON_ROUNDING = 0.24;
const ICON_MARGIN = 0.1;

export interface Solid {
  corners: HTMLElement[];
  margin: number;
}

const solids = new WeakMap<Element, Solid>();

/** The book, icon or logo tile that an element shows, if it is one. */
export function getSolid(element: Element): Solid | undefined {
  // Logos are round planets in space.
  if (element.matches(":root.space .logo-wrapper")) return undefined;
  const known = solids.get(element);
  if (known?.corners.every(({ isConnected }) => isConnected)) return known;

  const solid =
    createBook(element) ?? createIcon(element) ?? createTile(element);
  if (solid) solids.set(element, solid);
  return solid;
}

export function getCorners({ corners }: Solid): Point[] {
  return corners.map((corner) => {
    const { left, top } = corner.getBoundingClientRect();
    return { x: left, y: top };
  });
}

function createBook(element: Element): Solid | undefined {
  const book = element.querySelector(".book-3d");
  if (!book) return undefined;
  const corners = ["calc(var(--t) / 2)", "calc(var(--t) / -2)"].flatMap(
    (depth) => addCorners(book, 0, depth)
  );
  return { corners, margin: MARGIN };
}

function createIcon(element: Element): Solid | undefined {
  const icon = element.matches("[data-dot]")
    ? element.querySelector<HTMLElement>(".use-icon")
    : null;
  if (!icon) return undefined;
  return {
    corners: addCorners(icon, ICON_ROUNDING),
    margin:
      Math.min(MARGIN, icon.offsetWidth * ICON_MARGIN) +
      icon.offsetWidth * ICON_ROUNDING,
  };
}

/** The logos around the name, which sway. */
function createTile(element: Element): Solid | undefined {
  if (!(element instanceof HTMLElement) || !element.matches(".logo-wrapper"))
    return undefined;
  const radius = Number.parseFloat(getComputedStyle(element).borderRadius) || 0;
  return {
    corners: addCorners(element, radius / element.offsetWidth),
    margin: radius,
  };
}

function addCorners(parent: Element, inset: number, depth = "0px") {
  const sides = [inset, 1 - inset];
  return sides.flatMap((x) =>
    sides.map((y) => {
      const corner = document.createElement("span");
      corner.style.cssText = `position: absolute; left: ${x * 100}%; top: ${y * 100}%; width: 0; height: 0; transform: translateZ(${depth})`;
      parent.append(corner);
      return corner;
    })
  );
}
