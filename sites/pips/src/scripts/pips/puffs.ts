import type { Point } from "@/lib/dot-outline";

import type { Ground } from "./grounds";
import type { Pip } from "./pip";

const DRAWINGS = {
  dot: `<circle r="3.5"/>`,
  heart: `<path d="M0 5.5C-9-1-5.5-7 0-2.8C5.5-7 9-1 0 5.5Z" fill="oklch(0.7 0.19 10)"/>`,
  note: `<path d="M-2 5V-7L5-9V3" fill="none" stroke="currentColor" stroke-width="1.8"/><ellipse cx="-4" cy="5" rx="3" ry="2.3"/><ellipse cx="3" cy="3" rx="3" ry="2.3"/>`,
  sleep: `<path d="M-3-4H3L-3 4H3" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"/>`,
};

const RISE_MS = 1500;
const WORDS_MS = 1300;

const PETALS = [18, 52, 90, 155, 222, 285, 345];

/** Petals in rainbow colours that fly up from a point on screen. */
export function sparkle(sky: Ground, at: Point, count: number) {
  const { x, y } = sky.toLocal(at);
  for (let index = 0; index < count; index++) {
    const petal = document.createElement("div");
    petal.className = "petal";
    const hue = PETALS[Math.floor(Math.random() * PETALS.length)];
    petal.style.cssText = `left:${x}px;top:${y}px;background:oklch(0.82 0.13 ${hue})`;
    sky.element.append(petal);
    const angle = -Math.PI * (0.15 + Math.random() * 0.7);
    const reach = 26 + Math.random() * (count > 1 ? 70 : 22);
    void petal
      .animate(
        [
          { opacity: 1, transform: "scale(0.4)" },
          {
            offset: 0.5,
            opacity: 1,
            transform: `translate(${Math.cos(angle) * reach}px, ${Math.sin(angle) * reach}px) rotate(120deg)`,
          },
          {
            opacity: 0,
            transform: `translate(${Math.cos(angle) * reach * 1.3}px, ${Math.sin(angle) * reach * 0.6}px) rotate(260deg)`,
          },
        ],
        { duration: 900 + Math.random() * 500, easing: "ease-out" }
      )
      .finished.finally(() => petal.remove());
  }
}

/** Small things that float up from a pip and are gone. */
export function puff(pip: Pip, drawing: keyof typeof DRAWINGS) {
  const element = document.createElement("div");
  element.className = "pip-puff";
  element.innerHTML = `<svg width="1" height="1">${DRAWINGS[drawing]}</svg>`;
  const drift = (Math.random() - 0.5) * 34;
  float(pip, element, RISE_MS, [
    { opacity: 0, transform: "scale(0.3)" },
    {
      offset: 0.2,
      opacity: 1,
      transform: `translate(${drift * 0.3}px, -10px)`,
    },
    { opacity: 0, transform: `translate(${drift}px, -46px) scale(0.8)` },
  ]);
}

export function say(pip: Pip, words: string) {
  const element = document.createElement("div");
  element.className = "pip-words";
  element.textContent = words;
  float(pip, element, WORDS_MS, [
    { opacity: 0, transform: "translate(-50%, calc(-100% + 6px)) scale(0.7)" },
    { offset: 0.15, opacity: 1, transform: "translate(-50%, -100%)" },
    {
      offset: 0.75,
      opacity: 1,
      transform: "translate(-50%, calc(-100% - 2px))",
    },
    { opacity: 0, transform: "translate(-50%, calc(-100% - 10px))" },
  ]);
}

function float(
  { ground, top }: Pip,
  element: HTMLElement,
  duration: number,
  frames: Keyframe[]
) {
  element.style.left = `${top.x}px`;
  element.style.top = `${top.y}px`;
  ground.element.append(element);
  void element
    .animate(frames, { duration, easing: "ease-out", fill: "both" })
    .finished.finally(() => element.remove());
}
