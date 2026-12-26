import type { Point } from "@/lib/dot-outline";

import type { Colony } from ".";
import type { Friend } from "./friend";
import { puff, say } from "./puffs";

// Everything a pointer can do with a friend: come near, pet, poke, double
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

interface Hold {
  distance: number;
  friend: Friend;
  grip: Point;
  turns: number[];
  /** Which way it went last, to notice shaking. */
  way: number;
  start: number;
}

export function watchPlay(colony: Colony) {
  const { friends } = colony;
  let hold: Hold | undefined;
  let before: (Point & { time: number }) | undefined;
  let lastPoke = { friend: undefined as Friend | undefined, time: 0 };
  let petted = 0;
  let typed = "";
  let bored = 0;

  const findFriend = (target: EventTarget | null) =>
    friends.find(({ element }) => element.contains(target as Node | null));

  const wakeUp = (friend: Friend) => {
    friend.touched = performance.now();
    if (!friend.isAsleep) return;
    friend.isAsleep = false;
    friend.feel("surprised", 600);
    friend.hop(220);
  };

  const onMove = (event: PointerEvent) => {
    if (friends.length === 0) return;
    const at = { x: event.clientX, y: event.clientY };
    const moved = before ? Math.hypot(at.x - before.x, at.y - before.y) : 0;
    const seconds = before ? (event.timeStamp - before.time) / 1000 : 1;
    const speed = moved / Math.max(seconds, 0.001);

    if (hold) drag(hold, at, seconds);
    for (const friend of friends) {
      if (!friend.ground.isActive) continue;
      const near = friend.ground.toLocal(at);
      friend.lookAt(near);
      const distance = Math.hypot(near.x - friend.x, near.y - friend.y);
      if (friend.isAsleep && distance < NEAR) wakeUp(friend);
      if (!hold && speed > FAST && distance < FAST_NEAR && distance > NEAR / 2)
        friend.feel("surprised", 420);
    }

    const under = hold ? undefined : findFriend(event.target);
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
      for (const friend of friends) friend.lookAt(undefined);
      colony.wake();
    }, SEEN_MS);
  };

  const drag = (held: Hold, at: Point, seconds: number) => {
    const { friend, grip } = held;
    const local = friend.ground.toLocal(at);
    const next = { x: local.x - grip.x, y: local.y - grip.y };
    const x = next.x - friend.x;
    const y = next.y - friend.y;
    held.distance += Math.hypot(x, y);
    const share = Math.min(1, seconds / 0.05);
    friend.velocity = {
      x: friend.velocity.x + (x / seconds - friend.velocity.x) * share,
      y: friend.velocity.y + (y / seconds - friend.velocity.y) * share,
    };
    friend.x = next.x;
    friend.y = next.y;
    if (held.distance > POKE_DISTANCE) friend.feel("surprised", 200);

    const way = Math.sign(x);
    if (Math.abs(x) < 3 || way === held.way) return;
    held.way = way;
    const now = performance.now();
    held.turns = [...held.turns.filter((time) => now - time < SHAKE_MS), now];
  };

  const onDown = (event: PointerEvent) => {
    const friend = event.button === 0 ? findFriend(event.target) : undefined;
    if (!friend) return;
    event.preventDefault();
    const at = friend.ground.toLocal({ x: event.clientX, y: event.clientY });
    hold = {
      distance: 0,
      friend,
      grip: { x: at.x - friend.x, y: at.y - friend.y },
      start: performance.now(),
      turns: [],
      way: 0,
    };
    friend.isHeld = true;
    friend.velocity = { x: 0, y: 0 };
    wakeUp(friend);
    friend.wobble(3);
    colony.wake();
  };

  const onUp = (event: PointerEvent) => {
    if (!hold) return;
    const { distance, friend, start, turns } = hold;
    hold = undefined;
    friend.isHeld = false;
    friend.touched = performance.now();
    colony.wake();

    if (distance < POKE_DISTANCE && performance.now() - start < POKE_MS) {
      friend.velocity = { x: 0, y: 0 };
      poke(friend);
      return;
    }
    if (turns.length >= SHAKES) {
      friend.feel("dizzy", 2600);
      say(friend, "whoa");
      friend.wobble(8);
    }
    colony.settle(friend);
    // Resting the pointer before letting go puts it down gently.
    const isStill = before && event.timeStamp - before.time > 90;
    const speed = Math.hypot(friend.velocity.x, friend.velocity.y);
    const share = isStill ? 0 : Math.min(1, MAX_THROW / (speed || 1));
    friend.velocity = {
      x: friend.velocity.x * share,
      y: friend.velocity.y * share,
    };

    const other = friends.find(
      (candidate) =>
        candidate !== friend &&
        candidate.ground === friend.ground &&
        Math.hypot(candidate.x - friend.x, candidate.y - friend.y) <
          (candidate.radius + friend.radius) * 0.75
    );
    if (other && speed * share < 500) colony.merge(friend, other);
    colony.save();
  };

  const poke = (friend: Friend) => {
    const now = performance.now();
    const isDouble =
      lastPoke.friend === friend && now - lastPoke.time < DOUBLE_POKE_MS;
    lastPoke = { friend: isDouble ? undefined : friend, time: now };
    if (isDouble) {
      colony.divide(friend);
      return;
    }
    friend.wobble(9);
    friend.hop();
    friend.feel("happy", 800);
    const words = POKED[Math.floor(Math.random() * POKED.length)];
    if (words) say(friend, words);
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
