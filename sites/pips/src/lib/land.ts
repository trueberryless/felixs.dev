import { ISLANDS, type Island } from "./world";

// The meadow every page stands on. It runs from edge to edge, so its shape is
// a line from 0 to 1 that is stretched to the width of the screen.

/** The strip in front, in pixels. Its grass starts where the line says. */
export const MEADOW = { grass: 44, height: 150 };
/** The hill behind it, which carries houses and trees. */
export const HILL = { grass: 330, height: 470 };
const STEPS = 48;

/** The top of the meadow's grass at a spot from 0 to 1, in pixels. */
export function getMeadowLevel(island: Island, x: number): number {
  const seed = ISLANDS.indexOf(island) + 1;
  return (
    MEADOW.grass -
    13 * Math.sin(x * 5.2 + seed * 1.3) -
    7 * Math.sin(x * 12.4 + seed * 2.1)
  );
}

/** The top of the hill's grass at a spot from 0 to 1, in pixels. */
export function getHillLevel(island: Island, x: number): number {
  const seed = ISLANDS.indexOf(island) + 1;
  return (
    HILL.grass -
    26 * Math.sin(x * 3.4 + seed * 0.9) -
    10 * Math.sin(x * 8.1 + seed * 1.9)
  );
}

/** A filled wavy band as a path, 1000 wide and closed at the bottom. */
export function getBand(
  getLevel: (x: number) => number,
  height: number
): string {
  const line = Array.from({ length: STEPS + 1 }, (_, index) => {
    const x = index / STEPS;
    return `${(x * 1000).toFixed(1)} ${getLevel(x).toFixed(1)}`;
  });
  return `M${line.join("L")}L1000 ${height}L0 ${height}Z`;
}
