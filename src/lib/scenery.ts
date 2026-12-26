import { getGroundLevel } from "./land";
import { type Kind, SLOTS, type Thing } from "./world";

/** How wide each kind is, as a share of its island's width in percent. */
const SIZES: Record<Kind, number> = {
  bench: 6.4,
  blossom: 10,
  bush: 6.6,
  campfire: 7,
  flowers: 6.2,
  hammock: 14,
  house: 11,
  lantern: 4.2,
  mushroom: 5,
  picnic: 9,
  pond: 10.5,
  tree: 9.6,
  windmill: 11.5,
};
const STAGE_SIZES = [0, 0.52, 0.76, 1];
const SWAYING = new Set<Kind>(["blossom", "flowers", "hammock", "tree"]);
/** The colours of the rainbow, as hues. */
export const HUES = [18, 52, 88, 185, 235, 292, 345];
/** How much lower the front row stands. */
const FRONT = 0.075;

/** The markup of a thing on its island, the same on the server and later. */
export function drawThing({ kind, island, slot, stage }: Thing): string {
  const { row, x } = SLOTS[slot] ?? { row: "front", x: 0.5 };
  const level = getGroundLevel(island, x) + (row === "front" ? FRONT : 0.012);
  const size = SIZES[kind] * (STAGE_SIZES[stage] ?? 1);
  const hue = HUES[(slot * 3 + island.length) % HUES.length] ?? 0;
  const style = [
    `left:${(x * 100).toFixed(1)}%`,
    `top:${(level * 100).toFixed(2)}%`,
    `--size:${size.toFixed(2)}`,
    `--tint:oklch(0.8 0.115 ${hue})`,
    `--delay:${-(slot * 0.7).toFixed(1)}s`,
  ].join(";");
  const extra = MOVING_PARTS[kind] ?? "";
  return `<div class="thing" data-kind="${kind}" data-key="${slot}-${kind}-${stage}"${SWAYING.has(kind) ? " data-sways" : ""} style="${style}"><svg viewBox="${VIEWS[kind]}"><use href="#thing-${kind}"/></svg>${extra}</div>`;
}

/** Parts that move on their own, as layers the browser can animate cheaply. */
const MOVING_PARTS: Partial<Record<Kind, string>> = {
  campfire: `<svg class="thing-flame" viewBox="-38 -50 76 60"><use href="#thing-flame" y="-5"/></svg>`,
  windmill: `<svg class="thing-turn" viewBox="-56 -56 112 112"><use href="#thing-sails"/></svg>`,
};

const VIEWS: Record<Kind, string> = {
  bench: "-44 -44 88 48",
  blossom: "-58 -128 116 132",
  bush: "-40 -42 80 46",
  campfire: "-38 -50 76 60",
  flowers: "-40 -48 80 52",
  hammock: "-88 -98 176 104",
  house: "-62 -128 124 132",
  lantern: "-26 -84 52 88",
  mushroom: "-34 -52 68 56",
  picnic: "-54 -48 108 56",
  pond: "-60 -24 120 32",
  tree: "-52 -130 104 134",
  windmill: "-70 -162 140 166",
};
