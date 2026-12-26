import type { Ground } from "./grounds";

const BANDS = [18, 62, 98, 155, 222, 290];
const STAY_MS = 16_000;
const FADE_MS = 1400;
const WIDTH = 17;

/**
 * A rainbow that grows out of an island and stands behind it for a while.
 * Tells whether it did, since one at a time is more special.
 */
export function growRainbow({ host }: Ground): boolean {
  const island = host.closest("[data-island]");
  if (!island || island.querySelector(".island-rainbow")) return false;
  const rainbow = document.createElement("div");
  rainbow.className = "island-rainbow";
  rainbow.innerHTML = `<svg viewBox="0 0 1200 430">${BANDS.map((hue, index) => {
    const inset = index * (WIDTH - 1);
    return `<path pathLength="1" style="--i:${index};stroke:oklch(0.87 0.105 ${hue})" stroke-width="${WIDTH}" d="M${230 + inset} 235A${370 - inset} ${290 - inset} 0 0 1 ${970 - inset} 235"/>`;
  }).join("")}</svg>`;
  island.prepend(rainbow);
  setTimeout(() => {
    rainbow.toggleAttribute("data-old", true);
    setTimeout(() => rainbow.remove(), FADE_MS);
  }, STAY_MS);
  return true;
}
