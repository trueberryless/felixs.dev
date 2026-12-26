import { type Island, type Together, hasBoat, hasBridge } from "@/lib/world";

import type { Ground } from "./grounds";

// What only comes from visitors playing together: a boat that sails around an
// island, and rainbow steps between two neighbouring ones.

const STEPS = [18, 48, 72, 98, 155, 195, 235, 290];
const HUES = [18, 52, 88, 185, 235, 292, 345];
const HOP_MS = 420;
const WALK = { every: 15_000, chance: 0.5 };
const BODY =
  "M0-22C12.5-22 22-12.5 22 0C22 14 14.5 21 0 21C-14.5 21-22 14-22 0C-22-12.5-12.5-22 0-22Z";

export function updateTogether(together: Together) {
  for (const element of document.querySelectorAll<HTMLElement>(
    "[data-island]"
  )) {
    const island = element.dataset.island as Island;
    toggle(element, ".boat", hasBoat(together, island), createBoat);
    const content = element.parentElement?.querySelector(".stop-content");
    if (content)
      toggle(content, ".bridge", hasBridge(together, island), () =>
        createBridge(island)
      );
  }
}

/** Sends a Pip down some bridge on screen every now and then. */
export function startTravels() {
  setInterval(() => {
    if (document.hidden || Math.random() > WALK.chance) return;
    const bridge = [...document.querySelectorAll<HTMLElement>(".bridge")].find(
      (candidate) => {
        const { height, top } = candidate.getBoundingClientRect();
        return height > 0 && top < innerHeight * 0.6 && top + height > 200;
      }
    );
    if (bridge && !bridge.querySelector(".traveller")) walkDown(bridge);
  }, WALK.every);
}

/** Where the campfire of an island burns, from its left edge. */
export function getCampfire({ host, width }: Ground): number | undefined {
  const fire = host
    .closest("[data-island]")
    ?.querySelector<HTMLElement>("[data-kind='campfire']");
  return fire ? (Number.parseFloat(fire.style.left) / 100) * width : undefined;
}

function toggle(
  parent: Element,
  selector: string,
  isWanted: boolean,
  create: () => HTMLElement
) {
  const present = parent.querySelector(`:scope > ${selector}`);
  if (isWanted && !present) parent.append(create());
  if (!isWanted) present?.remove();
}

function createBoat() {
  const boat = document.createElement("div");
  boat.className = "boat";
  boat.innerHTML = `<div class="boat-hull"><svg viewBox="-60 -110 120 138"><use href="#world-boat"/></svg></div>`;
  // A poke makes it rock.
  boat.addEventListener("pointerdown", () => {
    boat.firstElementChild?.animate(
      [
        { transform: "none" },
        { transform: "translateY(-16px) rotate(-9deg)" },
        { transform: "translateY(4px) rotate(7deg)" },
        { transform: "none" },
      ],
      { duration: 900, easing: "ease-in-out" }
    );
  });
  return boat;
}

function createBridge(island: Island) {
  const bridge = document.createElement("div");
  bridge.className = `bridge is-${island.length % 2 === 0 ? "left" : "right"}`;
  bridge.setAttribute("aria-hidden", "true");
  bridge.innerHTML = STEPS.map(
    (hue, index) =>
      `<div class="step" style="--i:${index};--tint:oklch(0.85 0.105 ${hue})"><svg viewBox="0 0 90 44"><g fill="var(--tint)">${getStepPuffs(7)}</g><g fill="white">${getStepPuffs(0)}</g></svg></div>`
  ).join("");
  return bridge;
}

function getStepPuffs(sink: number) {
  return [
    [18, 24, 13],
    [36, 18, 16],
    [56, 18, 16],
    [73, 24, 13],
  ]
    .map(([x, y = 0, r]) => `<circle cx="${x}" cy="${y + sink}" r="${r}"/>`)
    .join("");
}

function walkDown(bridge: HTMLElement) {
  const steps = [...bridge.querySelectorAll<HTMLElement>(".step")];
  const spots = steps.map((step) => ({
    x: step.offsetLeft + step.offsetWidth / 2,
    y: step.offsetTop + 2,
  }));
  const traveller = document.createElement("div");
  traveller.className = "traveller";
  const hue = HUES[Math.floor(Math.random() * HUES.length)];
  traveller.innerHTML = `<svg viewBox="-24 -44 48 48"><g transform="translate(0 -21)"><path d="${BODY}" fill="oklch(0.74 0.14 ${hue})"/><path d="M-7.6-8V3M7.6-8V3" stroke="white" stroke-linecap="round" stroke-width="5.6"/></g></svg>`;
  bridge.append(traveller);

  const at = (x: number, y: number, squash = 1) =>
    `translate(${x}px, ${y}px) scale(${1 / squash}, ${squash})`;
  const frames: Keyframe[] = spots.flatMap(({ x, y }, index) => {
    const next = spots[index + 1];
    if (!next) return [{ transform: at(x, y) }];
    return [
      { transform: at(x, y, 0.8) },
      { transform: at((x + next.x) / 2, y - 24, 1.1) },
      { transform: at(next.x, next.y, 1) },
    ];
  });
  void traveller
    .animate(
      [
        {
          opacity: 0,
          transform: at(spots[0]?.x ?? 0, (spots[0]?.y ?? 0) - 20),
        },
        ...frames,
        {
          opacity: 0,
          transform: at(spots.at(-1)?.x ?? 0, (spots.at(-1)?.y ?? 0) + 26),
        },
      ],
      { duration: HOP_MS * frames.length * 0.6, easing: "linear" }
    )
    .finished.finally(() => traveller.remove());
}
