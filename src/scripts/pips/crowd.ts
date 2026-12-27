import { getAir } from "@/lib/places";

import type { Pip } from "./pip";

// How Pips share the sky and the grass: they bump into each other and shuffle
// apart until everyone has some space.

const SKY_SPACE = 36;
const SHUFFLE = { island: 320, sky: 700 };
/** Sidestepping a little, in radians, breaks up lines in the sky. */
const SIDESTEP = 0.4;
const EDGE = 8;
const HEADER = 84;

/** Lets Pips make room, and tells whether some still have to. */
export function spread(pips: Pip[], seconds: number): boolean {
  let isCrowded = false;
  const residents = pips.filter(({ ground }) => ground.island);
  const air = getAir(
    residents[0]?.ground.width ?? 0,
    residents.length,
    (residents[0]?.radius ?? 0) * 2
  );
  for (const [index, a] of pips.entries()) {
    for (const b of pips.slice(index + 1)) {
      if (a.ground !== b.ground || !canMove(a, b)) continue;
      const place = a.ground.island ? "island" : "sky";
      // On an island, Pips can only give way to the sides.
      const x = b.x - a.x || 0.5;
      const y = place === "island" ? 0 : b.y - a.y;
      if (place === "island" && Math.abs(b.y - a.y) > a.radius * 2) continue;
      const distance = Math.hypot(x, y);
      const gap = distance - a.radius - b.radius;
      const space = place === "island" ? air : SKY_SPACE;
      if (gap >= space) continue;
      isCrowded = true;
      if (gap < 0) collide(a, b, { x: x / distance, y: y / distance });
      const push = SHUFFLE[place] * (1 - Math.max(0, gap) / space) * seconds;
      const angle = Math.atan2(y, x) + (place === "sky" ? SIDESTEP : 0);
      const step = { x: Math.cos(angle) * push, y: Math.sin(angle) * push };
      a.velocity.x -= step.x;
      b.velocity.x += step.x;
      if (place === "island") continue;
      a.velocity.y -= step.y;
      b.velocity.y += step.y;
    }
  }
  return isCrowded;
}

/** Pips on their way are left alone, but they make room for visitors. */
function canMove(a: Pip, b: Pip) {
  if (a.isGuest && b.isGuest) return false;
  return [a, b].every(({ isBusy, isGuest }) => isGuest || !isBusy);
}

/** Keeps Pips in the sky on screen, and those on an island on its grass. */
export function keepInside(pip: Pip) {
  const { ground, radius } = pip;
  const room = radius + EDGE;
  if (ground.island) {
    bounce(pip, "x", ground.width * 0.03 + room, ground.width * 0.97 - room);
    return;
  }
  const width = document.documentElement.clientWidth;
  const from = ground.toLocal({ x: room, y: HEADER + room });
  const to = ground.toLocal({ x: width - room, y: innerHeight - room });
  bounce(pip, "x", from.x, to.x);
  bounce(pip, "y", from.y, to.y);
}

function collide(a: Pip, b: Pip, away: { x: number; y: number }) {
  const speed =
    (a.velocity.x - b.velocity.x) * away.x +
    (a.velocity.y - b.velocity.y) * away.y;
  if (speed <= 0) return;
  a.velocity.x -= away.x * speed;
  a.velocity.y -= away.y * speed;
  b.velocity.x += away.x * speed;
  b.velocity.y += away.y * speed;
  if (speed < 60) return;
  for (const pip of [a, b]) {
    pip.isAsleep = false;
    pip.wobble(Math.min(8, speed / 60));
    if (speed > 120) pip.feel("surprised", 350);
  }
}

function bounce(pip: Pip, axis: "x" | "y", from: number, to: number) {
  const inside = Math.max(from, Math.min(to, pip[axis]));
  if (inside === pip[axis]) return;
  pip[axis] = inside;
  const speed = pip.velocity[axis];
  pip.velocity[axis] = -speed * 0.7;
  if (Math.abs(speed) > 60) pip.wobble(Math.min(9, Math.abs(speed) / 90));
}
