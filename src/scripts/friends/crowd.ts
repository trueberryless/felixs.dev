import { type Friend, RADIUS } from "./friend";

// How friends share their ground: they bounce off each other and the edges of
// the screen, and shuffle apart until everyone has some space.

const PERSONAL_SPACE = 36;
/** Hats need more room above than there has to be at the sides. */
const HEADROOM = 0.8;
const SHUFFLE = 700;
/** Sidestepping a little, in radians, breaks up lines. */
const SIDESTEP = 0.4;
const EDGE = 8;
/** Thrown friends stay below the header, where they can be reached. */
const HEADER = 84;

/** Lets friends make room, and tells whether some still have to. */
export function spread(
  friends: Friend[],
  seconds: number,
  areJoining: (a: Friend, b: Friend) => boolean
): boolean {
  let isCrowded = false;
  for (const [index, a] of friends.entries()) {
    for (const b of friends.slice(index + 1)) {
      if (a.ground !== b.ground || a.isHeld || b.isHeld || areJoining(a, b))
        continue;
      // Two on the very same spot still need a direction to go.
      const x = b.x - a.x || 0.5;
      const y = (b.y - a.y) * HEADROOM;
      const distance = Math.hypot(x, y);
      const gap = distance - a.radius - b.radius;
      // Babies get the space they need once they are grown up.
      const space =
        PERSONAL_SPACE + Math.max(0, RADIUS - a.radius, RADIUS - b.radius);
      if (gap >= space) continue;
      isCrowded = true;
      const away = { x: x / distance, y: y / distance };
      if (gap < 0) collide(a, b, away);
      const push = SHUFFLE * (1 - Math.max(0, gap) / space) * seconds;
      const angle = Math.atan2(away.y, away.x) + SIDESTEP;
      const step = { x: Math.cos(angle) * push, y: Math.sin(angle) * push };
      a.velocity.x -= step.x;
      a.velocity.y -= step.y;
      b.velocity.x += step.x;
      b.velocity.y += step.y;
    }
  }
  return isCrowded;
}

export function keepOnScreen(friend: Friend, pageBottom: number) {
  const { ground, radius } = friend;
  const room = radius + EDGE;
  const width = document.documentElement.clientWidth;
  const bottom = Math.min(innerHeight, pageBottom);
  const from = ground.toLocal({ x: room, y: HEADER + room });
  const to = ground.toLocal({ x: width - room, y: bottom - room });
  bounce(friend, "x", from.x, to.x);
  bounce(friend, "y", from.y, to.y);
}

function collide(a: Friend, b: Friend, away: { x: number; y: number }) {
  const speed =
    (a.velocity.x - b.velocity.x) * away.x +
    (a.velocity.y - b.velocity.y) * away.y;
  if (speed <= 0) return;
  a.velocity.x -= away.x * speed;
  a.velocity.y -= away.y * speed;
  b.velocity.x += away.x * speed;
  b.velocity.y += away.y * speed;
  if (speed < 60) return;
  for (const friend of [a, b]) {
    friend.isAsleep = false;
    friend.wobble(Math.min(8, speed / 60));
    if (speed > 120) friend.feel("surprised", 350);
  }
}

function bounce(friend: Friend, axis: "x" | "y", from: number, to: number) {
  const inside = Math.max(from, Math.min(to, friend[axis]));
  if (inside === friend[axis]) return;
  friend[axis] = inside;
  const speed = friend.velocity[axis];
  friend.velocity[axis] = -speed * 0.7;
  if (Math.abs(speed) > 60) friend.wobble(Math.min(9, Math.abs(speed) / 90));
}
