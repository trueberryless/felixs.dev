import type { Ground } from "./grounds";

const BANDS = [18, 62, 98, 155, 222, 290];
const STAY_MS = 16_000;
const FADE_MS = 1400;
const WIDTH = 26;

/**
 * A rainbow that grows out of the hill and stands behind it for a while.
 * Tells whether it did, since one at a time is more special.
 */
export function growRainbow({ host }: Ground): boolean {
  const hill = host.closest("[data-island]")?.querySelector(".hill");
  if (!hill || hill.querySelector(".land-rainbow")) return false;
  const rainbow = document.createElement("div");
  rainbow.className = "land-rainbow";
  rainbow.innerHTML = `<svg viewBox="0 0 1200 600">${BANDS.map((hue, index) => {
    const inset = index * (WIDTH - 1);
    return `<path pathLength="1" style="--i:${index};stroke:oklch(0.87 0.105 ${hue})" stroke-width="${WIDTH}" d="M${20 + inset} 620A${580 - inset} ${570 - inset} 0 0 1 ${1180 - inset} 620"/>`;
  }).join("")}</svg>`;
  hill.prepend(rainbow);
  setTimeout(() => {
    rainbow.toggleAttribute("data-old", true);
    setTimeout(() => rainbow.remove(), FADE_MS);
  }, STAY_MS);
  return true;
}
