import type { Point } from "@/lib/dot-outline";

import type { Colony } from ".";
import type { Pip } from "./pip";
import { puff, say } from "./puffs";

// Everything a pointer can do with a pip: come near, pet, poke, double
// click, drag, throw, shake, and drop on another one.

const NEAR = 75;
const SEEN_MS = 4000;
const FAST = 2600;
const FAST_NEAR = 130;
/** Petting this far earns a heart. */
const PET_DISTANCE = 150;
const POKE_MS = 260;
const POKE_DISTANCE = 6;
const DOUBLE_POKE_MS = 340;
const SHAKES = 5;
const SHAKE_MS = 900;
const MAX_THROW = 2000;
const POKED = ["boop", "hihi", "hey!", "oh!", "again!", "tickles"];
const SECRET = "dot";

function getGrip(pip: Pip, { clientX, clientY }: PointerEvent): Point {
  const { x, y } = pip.ground.toLocal({ x: clientX, y: clientY });
  return { x: x - pip.x, y: y - pip.y };
}

function getDistance(pip: Pip, at: Point) {
  const { x, y } = pip.ground.toScreen(pip);
  return Math.hypot(x - at.x, y - at.y);
}

interface Hold {
  distance: number;
  pip: Pip;
  grip: Point;
  turns: number[];
  /** Which way it went last, to notice shaking. */
  way: number;
  start: number;
}

export function watchPlay(colony: Colony) {
  const { pips } = colony;
  let hold: Hold | undefined;
  let before: (Point & { time: number }) | undefined;
  let lastPoke = { pip: undefined as Pip | undefined, time: 0 };
  let petted = 0;
  let typed = "";
  let bored = 0;

  const findPip = (target: EventTarget | null) =>
    pips.find(({ element }) => element.contains(target as Node | null));

  const wakeUp = (pip: Pip) => {
    pip.touched = performance.now();
    if (!pip.isAsleep) return;
    pip.isAsleep = false;
    pip.feel("surprised", 600);
    pip.hop(220);
  };

  const onMove = (event: PointerEvent) => {
    if (pips.length === 0) return;
    const at = { x: event.clientX, y: event.clientY };
    const moved = before ? Math.hypot(at.x - before.x, at.y - before.y) : 0;
    const seconds = before ? (event.timeStamp - before.time) / 1000 : 1;
    const speed = moved / Math.max(seconds, 0.001);

    if (hold) drag(hold, at, seconds);
    for (const pip of pips) {
      const near = pip.ground.toLocal(at);
      pip.lookAt(near);
      const distance = Math.hypot(near.x - pip.x, near.y - pip.y);
      if (pip.isAsleep && distance < NEAR) wakeUp(pip);
      if (!hold && speed > FAST && distance < FAST_NEAR && distance > NEAR / 2)
        pip.feel("surprised", 420);
    }

    const under = hold ? undefined : findPip(event.target);
    if (under) {
      under.touched = performance.now();
      petted += moved;
      if (petted > PET_DISTANCE) {
        petted = 0;
        under.feel("happy", 900);
        under.blush(1400);
        under.wobble(1.6);
        puff(under, "heart");
      }
    } else petted = 0;

    before = { ...at, time: event.timeStamp };
    clearTimeout(bored);
    bored = window.setTimeout(() => {
      for (const pip of pips) pip.lookAt(undefined);
      colony.wake();
    }, SEEN_MS);
  };

  const drag = (held: Hold, at: Point, seconds: number) => {
    const { pip, grip } = held;
    const local = pip.ground.toLocal(at);
    const next = { x: local.x - grip.x, y: local.y - grip.y };
    const x = next.x - pip.x;
    const y = next.y - pip.y;
    held.distance += Math.hypot(x, y);
    const share = Math.min(1, seconds / 0.05);
    pip.velocity = {
      x: pip.velocity.x + (x / seconds - pip.velocity.x) * share,
      y: pip.velocity.y + (y / seconds - pip.velocity.y) * share,
    };
    pip.x = next.x;
    pip.y = next.y;
    if (held.distance > POKE_DISTANCE) pip.feel("surprised", 200);

    const way = Math.sign(x);
    if (Math.abs(x) < 3 || way === held.way) return;
    held.way = way;
    const now = performance.now();
    held.turns = [...held.turns.filter((time) => now - time < SHAKE_MS), now];
  };

  const onDown = (event: PointerEvent) => {
    const pip = event.button === 0 ? findPip(event.target) : undefined;
    if (!pip) return;
    event.preventDefault();
    hold = {
      distance: 0,
      pip,
      grip: { x: 0, y: 0 },
      start: performance.now(),
      turns: [],
      way: 0,
    };
    // In the sky it is in front of everything while someone carries it.
    pip.standOn(colony.sky);
    hold.grip = getGrip(pip, event);
    pip.isHeld = true;
    pip.velocity = { x: 0, y: 0 };
    wakeUp(pip);
    pip.wobble(3);
    colony.wake();
  };

  const onUp = (event: PointerEvent) => {
    if (!hold) return;
    const { distance, pip, start, turns } = hold;
    hold = undefined;
    pip.isHeld = false;
    pip.touched = performance.now();
    colony.wake();

    if (distance < POKE_DISTANCE && performance.now() - start < POKE_MS) {
      pip.velocity = { x: 0, y: 0 };
      colony.settle(pip);
      poke(pip);
      return;
    }
    if (turns.length >= SHAKES) {
      pip.feel("dizzy", 2600);
      say(pip, "whoa");
      pip.wobble(8);
    }
    colony.settle(pip);
    // Resting the pointer before letting go puts it down gently.
    const isStill = before && event.timeStamp - before.time > 90;
    const speed = Math.hypot(pip.velocity.x, pip.velocity.y);
    const share = isStill ? 0 : Math.min(1, MAX_THROW / (speed || 1));
    pip.velocity = {
      x: pip.velocity.x * share,
      y: pip.velocity.y * share,
    };

    const at = pip.ground.toScreen(pip);
    const other = pips.find(
      (candidate) =>
        candidate !== pip &&
        getDistance(candidate, at) < candidate.radius + pip.radius
    );
    if (other && speed * share < 500) colony.hug(pip, other);
  };

  const poke = (pip: Pip) => {
    const now = performance.now();
    const isDouble =
      lastPoke.pip === pip && now - lastPoke.time < DOUBLE_POKE_MS;
    lastPoke = { pip: isDouble ? undefined : pip, time: now };
    if (isDouble) {
      colony.divide(pip);
      return;
    }
    pip.wobble(9);
    pip.hop();
    pip.feel("happy", 800);
    const words = POKED[Math.floor(Math.random() * POKED.length)];
    if (words) say(pip, words);
  };

  // Spelling out the secret word lets one fall from the sky.
  const onKey = (event: KeyboardEvent) => {
    const { target } = event;
    if (
      event.key.length !== 1 ||
      (target instanceof Element &&
        target.closest("input, textarea, [contenteditable]"))
    )
      return;
    typed = (typed + event.key.toLowerCase()).slice(-SECRET.length);
    if (typed !== SECRET) return;
    typed = "";
    colony.drop();
  };

  addEventListener("pointermove", onMove, { passive: true });
  addEventListener("pointerdown", onDown);
  addEventListener("pointerup", onUp);
  addEventListener("pointercancel", onUp);
  addEventListener("keydown", onKey);
}
