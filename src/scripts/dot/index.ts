import {
  type DotIcon,
  getStretchTransform,
  getStretchVector,
} from "@/lib/dot-shape";
import {
  type SpringFeel,
  createSpring,
  isResting,
  jumpTo,
  stepSpring,
} from "@/lib/spring";
import "@/styles/dot.css";

import { isDotEnabled, onDotPreferenceChange } from "./preference";
import {
  type DotTarget,
  RESTING_TARGET,
  findTarget,
  getShape,
} from "./targets";

// Only draws the cursor. Hit testing stays native, so clicks are untouched.

const FOLLOW: SpringFeel = { damping: 0.86, frequency: 62 };
const MORPH: SpringFeel = { damping: 0.62, frequency: 30 };
const ATTACH: SpringFeel = { damping: 0.74, frequency: 34 };
const WOBBLE: SpringFeel = { damping: 0.42, frequency: 38 };
const PRESSED_SCALE = 0.72;
// Stretching reads on the small dot, a big shape would only look bent.
const STRETCH_SIZE = 16;

const ICONS: Record<DotIcon, string> = {
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  external: '<path d="M7 17 17 7M8 7h9v9"/>',
  open: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  play: '<path d="M8 5.5v13l10-6.5z" fill="currentColor"/>',
  zoom: '<path d="M12 5v14M5 12h14"/>',
};

const root = document.documentElement;
const dot = document.createElement("div");
const body = document.createElement("div");
const icons = new Map<DotIcon, SVGElement>();

const x = createSpring();
const y = createSpring();
const width = createSpring();
const height = createSpring();
const radius = createSpring();
const press = createSpring(1);
const stretchX = createSpring();
const stretchY = createSpring();
const springs = [x, y, width, height, radius, press, stretchX, stretchY];

let target: DotTarget = RESTING_TARGET;
let pointer: { x: number; y: number } | undefined;
let isShown = false;
let isHitStale = false;
let frame = 0;
let last = 0;

function build() {
  dot.id = "dot";
  dot.setAttribute("aria-hidden", "true");
  // The top layer keeps it above an open image dialog.
  dot.popover = "manual";
  body.className = "dot-body";
  for (const [name, path] of Object.entries(ICONS) as [DotIcon, string][]) {
    body.insertAdjacentHTML(
      "beforeend",
      `<svg viewBox="0 0 24 24" data-icon="${name}">${path}</svg>`
    );
    icons.set(name, body.lastElementChild as SVGElement);
  }
  dot.append(body);
  // Next to the body, since the router replaces that on every page.
  root.append(dot);
}

function setTarget(next: DotTarget) {
  if (next.element === target.element && next.kind === target.kind) return;
  target = next;
  dot.dataset.kind = next.kind;
  dot.toggleAttribute("data-inverted", next.isInverted);
  for (const [name, icon] of icons) {
    icon.toggleAttribute("data-shown", name === next.icon);
  }
}

function step(now: number) {
  frame = 0;
  const seconds = last ? (now - last) / 1000 : 1 / 60;
  last = now;
  if (!pointer) return;

  if (isHitStale || (target.element && !target.element.isConnected)) {
    isHitStale = false;
    setTarget(findTarget(document.elementFromPoint(pointer.x, pointer.y)));
  }

  const shape = getShape(target, pointer);
  const isAttached = target.kind === "wrap" || target.kind === "line";
  x.target = shape.x;
  y.target = shape.y;
  width.target = shape.width;
  height.target = shape.height;
  radius.target = shape.radius;

  const move = isAttached ? ATTACH : FOLLOW;
  stepSpring(x, move, seconds);
  stepSpring(y, move, seconds);
  for (const spring of [width, height, radius, press])
    stepSpring(spring, MORPH, seconds);

  const stretch = getStretchVector(x.velocity, y.velocity);
  stretchX.target = stretch.x;
  stretchY.target = stretch.y;
  stepSpring(stretchX, WOBBLE, seconds);
  stepSpring(stretchY, WOBBLE, seconds);
  paint();

  const isSettled = springs.every((spring) =>
    isResting(spring, spring === stretchX || spring === stretchY ? 0.002 : 0.05)
  );
  if (isSettled) last = 0;
  else frame = requestAnimationFrame(step);
}

function paint() {
  const w = Math.max(1, width.value);
  const h = Math.max(1, height.value);
  const share = Math.min(1, STRETCH_SIZE / Math.max(w, h));
  const { angle, long, short } = getStretchTransform(
    stretchX.value * share,
    stretchY.value * share
  );
  dot.style.transform = `translate3d(${x.value.toFixed(2)}px, ${y.value.toFixed(2)}px, 0)`;
  body.style.width = `${w.toFixed(2)}px`;
  body.style.height = `${h.toFixed(2)}px`;
  body.style.borderRadius = `${Math.max(0, radius.value).toFixed(2)}px`;
  const turn = angle.toFixed(4);
  body.style.transform = `translate(-50%, -50%) scale(${press.value.toFixed(3)}) rotate(${turn}rad) scale(${long.toFixed(3)}, ${short.toFixed(3)}) rotate(${-turn}rad)`;
}

function wake() {
  if (pointer) frame ||= requestAnimationFrame(step);
}

function show(at: { x: number; y: number }) {
  isShown = true;
  if (!dot.isConnected) build();
  // The first time on the landing page, the dot is the name's full stop.
  const origin = getBirthplace() ?? { ...at, size: 0 };
  jumpTo(x, origin.x);
  jumpTo(y, origin.y);
  jumpTo(width, origin.size);
  jumpTo(height, origin.size);
  jumpTo(radius, origin.size / 2);
  if (!dot.matches(":popover-open")) dot.showPopover();
  root.classList.add("has-dot");
}

function hide() {
  if (!isShown) return;
  isShown = false;
  pointer = undefined;
  cancelAnimationFrame(frame);
  frame = 0;
  last = 0;
  setTarget(RESTING_TARGET);
  root.classList.remove("has-dot");
}

let isBorn = false;
function getBirthplace() {
  if (isBorn) return undefined;
  isBorn = true;
  const box = document
    .querySelector("[data-name-dot]")
    ?.getBoundingClientRect();
  if (!box || box.bottom < 0 || box.top > innerHeight) return undefined;
  return {
    size: box.width,
    x: box.left + box.width / 2,
    y: box.top + box.height / 2,
  };
}

function onMove(event: PointerEvent) {
  if (event.pointerType === "touch") {
    hide();
    return;
  }
  if (!isDotEnabled() || root.dataset.naming !== undefined) return;
  pointer = { x: event.clientX, y: event.clientY };
  if (!isShown) {
    show(pointer);
    isHitStale = true;
  }
  wake();
}

function onOver(event: PointerEvent) {
  if (!isShown || event.pointerType === "touch") return;
  setTarget(findTarget(event.target as Element));
  wake();
}

function markStale() {
  isHitStale = true;
  wake();
}

function start() {
  addEventListener("pointermove", onMove, { passive: true });
  addEventListener("pointerover", onOver, { passive: true });
  root.addEventListener("pointerleave", hide);
  addEventListener("blur", hide);
  addEventListener("pointerdown", () => {
    press.target = PRESSED_SCALE;
    wake();
  });
  for (const type of ["pointerup", "pointercancel", "dragend"]) {
    addEventListener(type, () => {
      press.target = 1;
      wake();
    });
  }
  // A pressed control may look or be different afterwards.
  addEventListener("click", () => {
    target = { ...target, element: undefined };
    markStale();
  });
  addEventListener("scroll", markStale, { capture: true, passive: true });
  document.addEventListener("astro:page-load", markStale);
  onDotPreferenceChange(() => {
    if (!isDotEnabled()) hide();
  });

  // A modal opens above everything, so the dot goes back on top of it.
  new MutationObserver((changes) => {
    if (
      !isShown ||
      !changes.some(({ target: node }) => node instanceof HTMLDialogElement)
    )
      return;
    dot.hidePopover();
    dot.showPopover();
    markStale();
  }).observe(root, { attributeFilter: ["open"], subtree: true });
}

if ("popover" in HTMLElement.prototype) start();
