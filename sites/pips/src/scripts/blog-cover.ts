import {
  type SpringFeel,
  createSpring,
  isResting,
  jumpTo,
  stepSpring,
} from "@/lib/spring";

// The hovered post's cover grows out of the pointer, follows it beside the text
// and folds back into it.

const FLOAT: SpringFeel = { damping: 0.8, frequency: 12 };
const GROW: SpringFeel = { damping: 0.72, frequency: 14 };
const TILT: SpringFeel = { damping: 0.6, frequency: 10 };
/** The cover's size inside the pointer, about as wide as the dot. */
const FOLDED_SCALE = 0.05;
const POINTER_GAP = 28;
const TEXT_GAP = 28;
const SCREEN_GAP = 24;
/** How far the cover follows sideways while the pointer is on the text. */
const DRIFT = 0.12;
const MAX_TILT = 7;
const TILT_PER_SPEED = 0.006;

/** Floats the covers of the posts in `list` until the signal aborts. */
export function floatCovers(list: HTMLElement, signal: AbortSignal) {
  const preview = list.querySelector<HTMLElement>("[data-preview]");
  const image = preview?.querySelector("img");
  if (!preview || !image) return;

  const fine = window.matchMedia(
    "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)"
  );
  const x = createSpring();
  const y = createSpring();
  const scale = createSpring(FOLDED_SCALE);
  const tilt = createSpring();
  let active: HTMLElement | undefined;
  let pointer: { x: number; y: number } | undefined;
  let frame = 0;
  let last = 0;
  let request = 0;

  const aim = () => {
    if (!pointer) return;
    x.target = active
      ? getRestingX(active, preview.offsetWidth, pointer.x)
      : pointer.x;
    y.target = pointer.y;
  };

  const step = (now: number) => {
    const seconds = last ? Math.max(now - last, 1) / 1000 : 1 / 60;
    last = now;
    aim();
    stepSpring(x, FLOAT, seconds);
    stepSpring(y, FLOAT, seconds);
    stepSpring(scale, GROW, seconds);
    tilt.target = clamp((x.velocity + y.velocity) * TILT_PER_SPEED, MAX_TILT);
    stepSpring(tilt, TILT, seconds);

    const size = Math.max(FOLDED_SCALE, scale.value);
    preview.style.translate = `calc(${x.value.toFixed(1)}px - 50%) calc(${y.value.toFixed(1)}px - 50%)`;
    preview.style.scale = size.toFixed(4);
    preview.style.rotate = `${tilt.value.toFixed(2)}deg`;

    const isSettled =
      isResting(x) &&
      isResting(y) &&
      isResting(tilt) &&
      isResting(scale, 0.001);
    if (isSettled) last = 0;
    frame = isSettled ? 0 : requestAnimationFrame(step);
  };

  const wake = () => {
    frame ||= requestAnimationFrame(step);
  };

  // The previous cover blurs away at once, and a glow stands in until the
  // next one loads.
  const load = async (cover: string) => {
    const current = ++request;
    image.classList.add("is-loading");
    const next = new Image();
    next.src = cover;
    await next.decode().catch(() => undefined);
    if (current !== request) return;
    image.src = cover;
    image.classList.remove("is-loading");
  };

  const activate = (hit: Element | null) => {
    if (!pointer) return;
    const link = hit?.closest<HTMLElement>(".post-link") ?? undefined;
    const cover = link?.dataset.cover;
    if (link !== active && cover) {
      if (!active) {
        jumpTo(x, pointer.x);
        jumpTo(y, pointer.y);
      }
      void load(cover);
    }
    active = cover ? link : undefined;
    scale.target = active ? 1 : FOLDED_SCALE;
    preview.classList.toggle("is-visible", active !== undefined);
    wake();
  };

  list.addEventListener(
    "pointermove",
    (event) => {
      if (!fine.matches || event.pointerType !== "mouse") return;
      pointer = { x: event.clientX, y: event.clientY };
      activate(event.target as Element);
    },
    { signal }
  );
  list.addEventListener("pointerleave", () => activate(null), { signal });
  // Scrolling moves another post under a resting pointer.
  window.addEventListener(
    "scroll",
    () => {
      if (active && pointer)
        activate(document.elementFromPoint(pointer.x, pointer.y));
    },
    { passive: true, signal }
  );

  if (fine.matches) preloadCovers(list);
}

/** Next to the pointer, but never over the text the cover belongs to. */
function getRestingX(link: HTMLElement, width: number, pointerX: number) {
  const { left } = link.getBoundingClientRect();
  const textEnd = Math.max(
    ...[...link.children].map((part) => part.getBoundingClientRect().right)
  );
  const besideText = textEnd + TEXT_GAP + (pointerX - left) * DRIFT;
  const lastOnScreen = document.documentElement.clientWidth - SCREEN_GAP;
  return (
    Math.min(
      Math.max(besideText, pointerX + POINTER_GAP) + width,
      lastOnScreen
    ) -
    width / 2
  );
}

function clamp(value: number, limit: number) {
  return Math.max(-limit, Math.min(limit, value));
}

// Covers are small, so they load ahead while the browser is idle.
function preloadCovers(list: HTMLElement) {
  const preload = () => {
    for (const link of list.querySelectorAll<HTMLElement>("[data-cover]"))
      new Image().src = link.dataset.cover ?? "";
  };
  if ("requestIdleCallback" in window) requestIdleCallback(preload);
  else setTimeout(preload, 1500);
}
