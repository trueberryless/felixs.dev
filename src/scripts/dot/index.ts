import {
  type Outline,
  type Point,
  getBounds,
  getBoxOutline,
  mixOutlines,
} from "@/lib/dot-outline";
import {
  type SpringFeel,
  createSpring,
  isResting,
  jumpTo,
  stepSpring,
} from "@/lib/spring";

import { adoptStyles } from "../adopt-styles";
import { countFriends } from "../friends/memory";
import { isDotEnabled, onDotPreferenceChange } from "./preference";
import { getTailOutline, resetTail, stepTail } from "./tail";
import {
  type DotShape,
  type DotTarget,
  RESTING_TARGET,
  findTarget,
  getShape,
} from "./targets";

import styles from "@/styles/dot.css?inline";

// Only draws the cursor. Hit testing stays native, so clicks are untouched.
// The dot always sits exactly at the pointer or its target. Springs only carry
// the way between the two and the shape.

const TRAVEL: SpringFeel = { damping: 0.82, frequency: 36 };
const MORPH: SpringFeel = { damping: 0.74, frequency: 32 };
const PRESSED_SCALE = 0.97;
const PRESSED_DOT_SCALE = 0.72;
/** Moving this far during the opening takes the dot out of the name. */
const TAKEOVER_DISTANCE = 16;
/** How long to keep watching a target that may still start to move. */
const LINGER_MS = 600;
/** Resting this long on an empty spot turns the dot into a little friend. */
const REST_MS = 4000;
/** Moving this far wakes it up again, so a trembling hand does not. */
const WAKE_DISTANCE = 5;

const root = document.documentElement;
const dot = document.createElement("div");
const body = document.createElement("div");

const offsetX = createSpring();
const offsetY = createSpring();
const width = createSpring();
const height = createSpring();
const radius = createSpring();
const press = createSpring(1);
const blend = createSpring(1);
const springs = [offsetX, offsetY, width, height, radius, press];

let target: DotTarget = RESTING_TARGET;
let pointer: Point | undefined;
let pressedAt: Point | undefined;
let position: Point = { x: 0, y: 0 };
let isShown = false;
let isHitStale = false;
let needsRebase = false;
let frame = 0;
let last = 0;
let lingerUntil = 0;
let restTimer = 0;
/** Where the dot turned into a friend, while it is one. */
let restingAt: Point | undefined;
let friends: typeof import("../friends") | undefined;
let lastShape: DotShape | undefined;
/** What is drawn while the dot is, or was just, the outline of a solid. */
let outline: Outline | undefined;
let previousOutline: Outline = [];

function build() {
  dot.id = "dot";
  dot.setAttribute("aria-hidden", "true");
  // The top layer keeps it above an open image dialog.
  dot.popover = "manual";
  body.className = "dot-body";
  dot.append(body);
  // Next to the body, since the router replaces that on every page.
  root.append(dot);
}

function setTarget(next: DotTarget) {
  if (next.element === target.element && next.kind === target.kind) return;
  // Text the pointer moves across keeps the caret where the pointer is.
  needsRebase ||= isHeld(next) || isHeld(target);
  target = next;
  dot.dataset.kind = next.kind;
  dot.toggleAttribute("data-inverted", next.isInverted);
}

function isHeld({ kind }: DotTarget) {
  return kind !== "dot" && kind !== "caret";
}

function step(now: number) {
  frame = 0;
  const seconds = last ? Math.max(now - last, 1) / 1000 : 1 / 60;
  last = now;
  if (!pointer) return;

  if (isHitStale || (target.element && !target.element.isConnected)) {
    isHitStale = false;
    setTarget(findTarget(document.elementFromPoint(pointer.x, pointer.y)));
  }

  const shape = getShape(target, pointer);
  if (needsRebase && (shape.outline || outline)) {
    previousOutline = outline ?? getSpringOutline();
    jumpTo(blend, 0);
    blend.target = 1;
  }
  // Another width means the next line of a link or a control that changed.
  const isResized = !shape.outline && Math.abs(shape.width - width.target) > 1;
  if (needsRebase || isResized) {
    needsRebase = false;
    offsetX.value = position.x - shape.x;
    offsetY.value = position.y - shape.y;
  }
  width.target = shape.width;
  height.target = shape.height;
  radius.target = shape.radius;

  stepSpring(offsetX, TRAVEL, seconds);
  stepSpring(offsetY, TRAVEL, seconds);
  for (const spring of [width, height, radius, press, blend])
    stepSpring(spring, MORPH, seconds);
  const isBlending = !isResting(blend, 0.002);
  outline =
    shape.outline || (outline && isBlending)
      ? mixOutlines(
          previousOutline,
          shape.outline ?? getSpringOutline(),
          isBlending ? blend.value : 1
        )
      : undefined;

  position = { x: shape.x + offsetX.value, y: shape.y + offsetY.value };
  const isTrailing = stepTail(position, seconds);
  paint();

  if (isHeld(target) && hasMoved(shape)) lingerUntil = now + LINGER_MS;
  lastShape = shape;
  const isSettled =
    now > lingerUntil &&
    !isBlending &&
    !isTrailing &&
    springs.every((spring) => isResting(spring));
  if (isSettled) last = 0;
  else frame = requestAnimationFrame(step);
}

function hasMoved(shape: DotShape) {
  const before = lastShape;
  if (!before) return true;
  const change = (["height", "width", "x", "y"] as const).reduce(
    (sum, side) => sum + Math.abs(shape[side] - before[side]),
    0
  );
  return change > 0.05;
}

function getSpringOutline() {
  return getBoxOutline({
    height: height.value,
    radius: radius.value,
    width: width.value,
  });
}

function paint() {
  const drawn =
    outline ??
    (isHeld(target) ? undefined : getTailOutline(position, width.value));
  const bounds = drawn && getBounds(drawn);
  const w = Math.max(1, bounds?.width ?? width.value);
  const h = Math.max(1, bounds?.height ?? height.value);
  const x = position.x + (bounds?.x ?? 0);
  const y = position.y + (bounds?.y ?? 0);
  dot.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
  body.style.width = `${w.toFixed(2)}px`;
  body.style.height = `${h.toFixed(2)}px`;
  body.style.borderRadius = drawn
    ? "0"
    : `${Math.max(0, radius.value).toFixed(2)}px`;
  body.style.clipPath =
    drawn && bounds
      ? `polygon(${drawn
          .map(
            (point) =>
              `${(point.x - bounds.x + w / 2).toFixed(2)}px ${(point.y - bounds.y + h / 2).toFixed(2)}px`
          )
          .join(", ")})`
      : "";
  body.style.transform = `translate(-50%, -50%) scale(${press.value.toFixed(3)})`;
}

function wake() {
  lingerUntil = performance.now() + LINGER_MS;
  if (pointer) frame ||= requestAnimationFrame(step);
}

function show(from: Point & { size: number }) {
  isShown = true;
  if (!dot.isConnected) build();
  position = { x: from.x, y: from.y };
  resetTail(position);
  for (const spring of [offsetX, offsetY]) jumpTo(spring, 0);
  jumpTo(width, from.size);
  jumpTo(height, from.size);
  jumpTo(radius, from.size / 2);
  jumpTo(blend, 1);
  outline = undefined;
  needsRebase = true;
  if (!dot.matches(":popover-open")) dot.showPopover();
  root.classList.add("has-dot");
}

function hide() {
  if (!isShown) return;
  clearTimeout(restTimer);
  leaveFriend();
  isShown = false;
  pointer = undefined;
  cancelAnimationFrame(frame);
  frame = 0;
  last = 0;
  setTarget(RESTING_TARGET);
  root.classList.remove("has-dot");
}

/** Starts waiting for the pointer to rest, from the beginning. */
function stir() {
  if (restingAt) leaveFriend();
  clearTimeout(restTimer);
  restTimer = window.setTimeout(rest, REST_MS);
}

async function rest() {
  if (!canRest()) return;
  const at = pointer;
  friends ??= await import("../friends");
  if (!at || at !== pointer || !canRest() || !friends.rise(at)) return;
  restingAt = at;
  dot.toggleAttribute("data-resting", true);
}

async function loadFriends() {
  friends = await import("../friends");
}

function canRest() {
  return (
    isShown &&
    target.kind === "dot" &&
    !target.element &&
    !document.hidden &&
    root.dataset.naming === undefined
  );
}

/** The dot leaves the friend it turned into, which stays behind. */
function leaveFriend() {
  if (!restingAt) return;
  restingAt = undefined;
  dot.removeAttribute("data-resting");
  const from = friends?.release();
  if (from) show(from);
  isHitStale = true;
  wake();
}

/** The name's full stop, which is the dot until the pointer takes it. */
function getFullStop() {
  const mark = document.querySelector<HTMLElement>("[data-name-dot]");
  const box = mark?.getBoundingClientRect();
  if (!mark || !box || box.bottom < 0 || box.top > innerHeight)
    return undefined;
  return {
    mark,
    size: box.height,
    x: box.left + box.width / 2,
    y: box.top + box.height / 2,
  };
}

function takeFromName(at: Point) {
  const stop = getFullStop();
  show(stop ?? { ...at, size: 0 });
  for (const animation of stop?.mark.getAnimations() ?? []) animation.cancel();
  delete root.dataset.naming;
}

function onMove(event: PointerEvent) {
  if (event.pointerType === "touch") {
    hide();
    return;
  }
  if (!isDotEnabled()) return;
  // Browsers show their own cursor over a window that is not in use.
  if (!document.hasFocus()) {
    hide();
    return;
  }
  const { clientX: x, clientY: y } = event;
  if (restingAt && Math.hypot(x - restingAt.x, y - restingAt.y) < WAKE_DISTANCE)
    return;
  pointer = { x, y };
  stir();
  const isNaming = root.dataset.naming !== undefined;
  if (isShown && isNaming) {
    const from = pressedAt ?? pointer;
    const moved = Math.hypot(pointer.x - from.x, pointer.y - from.y);
    if (moved < TAKEOVER_DISTANCE) return;
  }
  if (!isShown || isNaming) {
    takeFromName(pointer);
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
  adoptStyles(styles);
  addEventListener("pointermove", onMove, { passive: true });
  addEventListener("pointerover", onOver, { passive: true });
  root.addEventListener("pointerleave", hide);
  addEventListener("blur", hide);
  // Going back can bring this page back as it was left.
  addEventListener("pagehide", hide);
  addEventListener("pointerdown", (event) => {
    pressedAt = { x: event.clientX, y: event.clientY };
    stir();
    press.target = isHeld(target) ? PRESSED_SCALE : PRESSED_DOT_SCALE;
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
    needsRebase = true;
    markStale();
  });
  addEventListener(
    "scroll",
    () => {
      stir();
      markStale();
    },
    { capture: true, passive: true }
  );
  addEventListener("keydown", stir);
  for (const type of ["astro:after-swap", "astro:page-load"])
    document.addEventListener(type, markStale);
  if (isDotEnabled() && countFriends() > 0) void loadFriends();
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
