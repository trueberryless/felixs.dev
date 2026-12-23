import { type Landing, getHops } from "@/lib/hop";

// Inlined right after the hero's markup, so the letters never flash in their
// final colour first.

const FONT_PATIENCE_MS = 1200;
const DROP_MS = 380;
const HOP_MS = 168;
const QUICKEST_MS = 96;
const FINAL_HOP_MS = 330;
const HURRY = 5;
const PALE = 0.16;

declare global {
  interface Window {
    heroName?: { play: (isFull: boolean) => void };
  }
}

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let running: Animation[] = [];

function play(isFull: boolean) {
  const name = document.querySelector<HTMLElement>("[data-name]");
  if (!name) return;
  stop();
  if (reducedMotion.matches) return;

  const letters = [...name.querySelectorAll<HTMLElement>("[data-letter]")];
  if (!isFull) {
    settle(name);
    return;
  }

  document.documentElement.dataset.naming = "";
  // The letters wait in a pale ink until the font and the drop are there.
  const pale = letters.map((letter) =>
    letter.animate([{ opacity: PALE }, { opacity: PALE }], {
      fill: "both",
      duration: 1,
    })
  );
  const logos = hideLogos();
  running = [...pale, ...logos];
  const token = running;
  const ready = document.fonts.load(
    `700 100px ${getComputedStyle(name).fontFamily}`,
    name.dataset.name
  );
  const patience = new Promise((resolve) =>
    setTimeout(resolve, FONT_PATIENCE_MS)
  );
  void Promise.race([ready, patience])
    .catch(() => undefined)
    // One frame later the letters have their final places.
    .then(() => new Promise(requestAnimationFrame))
    .then(() => {
      if (running !== token || !name.isConnected) return;
      if (!hop(name, letters)) stop();
      for (const animation of token) animation.cancel();
    });
}

function hop(name: HTMLElement, letters: HTMLElement[]) {
  const ball = name.querySelector<HTMLElement>("[data-ball]");
  const lift = ball?.firstElementChild as HTMLElement | null;
  const drop = lift?.firstElementChild as HTMLElement | null;
  const stopMark = name.querySelector<HTMLElement>("[data-name-dot]");
  if (!ball || !lift || !drop || !stopMark) return false;

  const frame = name.getBoundingClientRect();
  const fontSize = Number.parseFloat(getComputedStyle(name).fontSize);
  const size = stopMark.offsetWidth;
  const measure = createMeasure(name);
  const spots = letters.map((letter): Landing => {
    const box = letter.getBoundingClientRect();
    return {
      x: box.left - frame.left + box.width / 2,
      y: box.top - frame.top + measure(letter) - size / 2,
    };
  });

  const hops = getHops(spots, {
    drop: spots[0]!.y + frame.top + size,
    dropMs: DROP_MS,
    hopMs: HOP_MS,
    lift: fontSize * 0.34,
    quickestMs: QUICKEST_MS,
  });

  // The last hop goes to the baseline and bounces twice before it rests.
  const from = spots.at(-1)!;
  const rest = stopMark.getBoundingClientRect();
  const to = {
    x: rest.left - frame.left + size / 2,
    y: rest.top - frame.top + size / 2,
  };
  const end = getHops([from, to, to, to], {
    drop: 0,
    dropMs: 1,
    hopMs: FINAL_HOP_MS,
    lift: fontSize * 0.42,
    quickestMs: 90,
  });

  ball.hidden = false;
  const landAt = hops.total + end.landings[1]!;
  const timeline = [
    ball.animate(hops.x, { duration: hops.total, fill: "forwards" }),
    lift.animate(hops.y, { duration: hops.total, fill: "forwards" }),
    ball.animate(end.x, {
      delay: hops.total,
      duration: end.total,
      fill: "forwards",
    }),
    lift.animate(end.y, {
      delay: hops.total,
      duration: end.total,
      fill: "forwards",
    }),
    ...[...hops.landings, landAt].map((at) => squash(drop, at)),
    ...letters.flatMap((letter, index) => dip(letter, hops.landings[index]!)),
    ...popLogos(rest, landAt),
    stopMark.animate([{ opacity: 0 }, { opacity: 0 }], {
      duration: hops.total + end.total,
    }),
  ];
  running = timeline;

  const hurry = () => {
    for (const animation of timeline) animation.updatePlaybackRate(HURRY);
  };
  const events = ["keydown", "pointerdown", "touchmove", "wheel"] as const;
  for (const type of events) {
    addEventListener(type, hurry, { once: true, passive: true });
  }
  void Promise.allSettled([timeline.at(-1)!.finished]).then(() => {
    for (const type of events) removeEventListener(type, hurry);
    if (running !== timeline) return;
    ball.hidden = true;
    delete document.documentElement.dataset.naming;
  });
  return true;
}

function squash(drop: HTMLElement, at: number) {
  return drop.animate(
    [
      { scale: "0.86 1.2" },
      { offset: 0.35, scale: "1.5 0.6" },
      { offset: 0.7, scale: "0.88 1.14" },
      { scale: "1 1" },
    ],
    { delay: Math.max(0, at - 38), duration: 116, easing: "ease-out" }
  );
}

function dip(letter: HTMLElement, at: number) {
  return [
    letter.animate([{ opacity: PALE }, { opacity: 1 }], {
      delay: at,
      duration: 180,
      easing: "ease-out",
      fill: "backwards",
    }),
    letter.animate(
      [
        { scale: "1 1" },
        { offset: 0.16, scale: "1.05 0.86" },
        { offset: 0.42, scale: "0.98 1.05" },
        { offset: 0.7, scale: "1.005 0.985" },
        { scale: "1 1" },
      ],
      { delay: at - 10, duration: 460, easing: "ease-out" }
    ),
  ];
}

// The page was opened from another one, so only the full stop drops in.
function settle(name: HTMLElement) {
  const stopMark = name.querySelector<HTMLElement>("[data-name-dot]");
  if (stopMark) running = [dropIn(stopMark)];
}

function dropIn(mark: HTMLElement) {
  return mark.animate(
    [
      { easing: "ease-in", opacity: 0, transform: "translateY(-3em)" },
      { easing: "ease-out", offset: 0.45, opacity: 1, transform: "none" },
      { easing: "ease-in", offset: 0.65, transform: "translateY(-0.5em)" },
      { easing: "ease-out", offset: 0.83, transform: "none" },
      { easing: "ease-in", offset: 0.92, transform: "translateY(-0.1em)" },
      { transform: "none" },
    ],
    { delay: 260, duration: 760, fill: "backwards" }
  );
}

function getLogos() {
  return [...document.querySelectorAll<HTMLElement>(".logo-wrapper")].filter(
    (logo) => logo.offsetParent !== null
  );
}

function hideLogos() {
  return getLogos().map((logo) =>
    logo.animate([{ scale: 0 }, { scale: 0 }], { duration: 1, fill: "both" })
  );
}

// The landing sends out a ripple, and each logo pops up as it passes.
function popLogos(rest: DOMRect, at: number) {
  return getLogos().map((logo) => {
    const box = logo.parentElement!.getBoundingClientRect();
    const distance = Math.hypot(box.left - rest.left, box.top - rest.top);
    return logo.animate(
      [
        { scale: 0 },
        { offset: 0.55, scale: 1.14 },
        { offset: 0.8, scale: 0.97 },
        { scale: 1 },
      ],
      {
        delay: at + distance * 0.42,
        duration: 620,
        easing: "ease-out",
        fill: "backwards",
      }
    );
  });
}

// Letters differ in height, so the drop lands on each one's own top.
function createMeasure(name: HTMLElement) {
  const context = document.createElement("canvas").getContext("2d");
  const style = getComputedStyle(name);
  if (context)
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  return (letter: HTMLElement) => {
    const metrics = context?.measureText(letter.textContent ?? "");
    if (!metrics) return 0;
    const {
      actualBoundingBoxAscent,
      fontBoundingBoxAscent,
      fontBoundingBoxDescent,
    } = metrics;
    const leading =
      (letter.offsetHeight - fontBoundingBoxAscent - fontBoundingBoxDescent) /
      2;
    return leading + fontBoundingBoxAscent - actualBoundingBoxAscent;
  };
}

function stop() {
  for (const animation of running) animation.cancel();
  running = [];
  delete document.documentElement.dataset.naming;
  const ball = document.querySelector<HTMLElement>("[data-ball]");
  if (ball) ball.hidden = true;
}

// The router runs inline scripts again after every visit to the page. A page
// opened further down, like after a reload, skips the show.
const isFirstLoad = !window.heroName;
window.heroName ??= { play };
window.heroName.play(isFirstLoad && scrollY < innerHeight / 2);
