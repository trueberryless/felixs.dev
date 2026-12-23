import { type Spot, getSweep } from "@/lib/sweep";

// The name's full stop glides along the letters and inks them on its way.
// Inlined right after the hero's markup, so the letters never flash in their
// final colour first.

const FONT_PATIENCE_MS = 1200;
const APPEAR_MS = 260;
const SWEEP_MS = 1250;
const INK_MS = 620;
const LOGO_MS = 700;
const PALE = 0.12;
const SMOOTH = "cubic-bezier(0.22, 1, 0.36, 1)";

declare global {
  interface Window {
    heroName?: { play: () => void };
  }
}

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let running: Animation[] = [];

function play() {
  for (const animation of running) animation.cancel();
  running = [];
  const name = document.querySelector<HTMLElement>("[data-name]");
  const dot = name?.querySelector<HTMLElement>("[data-name-dot]");
  if (!name || !dot || reducedMotion.matches) return;

  const letters = [...name.querySelectorAll<HTMLElement>("[data-letter]")];
  const logos = getLogos();
  document.documentElement.dataset.naming = "";
  const waiting = [
    ...letters.map((letter) => hold(letter, PALE)),
    ...[dot, ...logos].map((element) => hold(element, 0)),
  ];
  running = waiting;

  const font = getComputedStyle(name).fontFamily;
  const ready = document.fonts.load(`700 100px ${font}`, name.dataset.name);
  const patience = new Promise((resolve) =>
    setTimeout(resolve, FONT_PATIENCE_MS)
  );
  void Promise.race([ready, patience])
    .catch(() => undefined)
    // One frame later the letters have their final places.
    .then(() => new Promise(requestAnimationFrame))
    .then(() => {
      if (running !== waiting || !name.isConnected) return;
      running = write(dot, letters, logos);
      for (const animation of waiting) animation.cancel();
    });
}

function write(dot: HTMLElement, letters: HTMLElement[], logos: HTMLElement[]) {
  const end = getMiddle(dot);
  // Words break onto their own lines on narrow screens.
  const lines: Spot[][] = [];
  for (const letter of letters) {
    const { x } = getMiddle(letter);
    const bottom = letter.getBoundingClientRect().bottom;
    const y = end.y + bottom - letters.at(-1)!.getBoundingClientRect().bottom;
    const line = lines.at(-1);
    if (line && Math.abs(line[0]!.y - y) < 4) line.push({ x, y });
    else lines.push([{ x, y }]);
  }
  const { keyframes, passedAt } = getSweep(lines, end);

  const sweep = dot.animate(keyframes, {
    delay: APPEAR_MS,
    duration: SWEEP_MS,
    fill: "backwards",
  });
  void sweep.finished
    .then(() => delete document.documentElement.dataset.naming)
    // The pointer took the dot, which ends the opening by itself.
    .catch(() => undefined);

  return [
    sweep,
    dot.animate([{ opacity: 0 }, { opacity: 1 }], { duration: APPEAR_MS }),
    ...letters.map((letter, index) =>
      letter.animate([{ opacity: PALE }, { opacity: 1 }], {
        delay: APPEAR_MS + passedAt[index]! * SWEEP_MS,
        duration: INK_MS,
        easing: SMOOTH,
        fill: "backwards",
      })
    ),
    ...logos.map((logo, index) =>
      logo.animate(
        [
          { opacity: 0, scale: 0.9 },
          { opacity: 1, scale: 1 },
        ],
        {
          delay: APPEAR_MS + SWEEP_MS * 0.6 + index * 45,
          duration: LOGO_MS,
          easing: SMOOTH,
          fill: "backwards",
        }
      )
    ),
  ];
}

function hold(element: HTMLElement, opacity: number) {
  return element.animate([{ opacity }, { opacity }], {
    duration: 1,
    fill: "both",
  });
}

function getLogos() {
  return [...document.querySelectorAll<HTMLElement>(".logo-wrapper")].filter(
    (logo) => logo.offsetParent !== null
  );
}

function getMiddle(element: HTMLElement): Spot {
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

// The router runs inline scripts again after every visit to the page. A page
// opened further down, like after a reload, skips the show.
const isFirstLoad = !window.heroName;
window.heroName ??= { play };
if (isFirstLoad && scrollY < innerHeight / 2) play();
