import { type Outline, type Point, getDropOutline } from "@/lib/dot-outline";

// A drop of ink: the front is always the full circle at the pointer, and a
// few smaller circles follow the way it came. Nothing ever points ahead, so
// circling around bends the tail inwards instead of poking out of the curve.

const FOLLOW_SECONDS = 0.017;
/** The circles behind the first, as shares of its radius. */
const SHARES = [0.8, 0.56, 0.32];
const MAX_GAP = 11;
/** Shorter tails hide inside the circle. */
const MIN_LENGTH = 0.6;
// Big shapes have no tail, and it fades in as they shrink to the dot.
const BIG = 30;
const SMALL = 18;

const followers: Point[] = SHARES.map(() => ({ x: 0, y: 0 }));

export function resetTail({ x, y }: Point) {
  for (const follower of followers) Object.assign(follower, { x, y });
}

/** Lets the tail catch up, and tells whether it still has to. */
export function stepTail(head: Point, seconds: number): boolean {
  const share = 1 - Math.exp(-seconds / FOLLOW_SECONDS);
  let leader = head;
  for (const follower of followers) {
    follower.x += (leader.x - follower.x) * share;
    follower.y += (leader.y - follower.y) * share;
    const gap = Math.hypot(leader.x - follower.x, leader.y - follower.y);
    if (gap > MAX_GAP) {
      follower.x = leader.x + ((follower.x - leader.x) / gap) * MAX_GAP;
      follower.y = leader.y + ((follower.y - leader.y) / gap) * MAX_GAP;
    }
    leader = follower;
  }
  return getLength(head) > 0.1;
}

/** The drop around the head, or nothing while it is only a circle. */
export function getTailOutline(head: Point, size: number): Outline | undefined {
  const presence = Math.min(1, Math.max(0, (BIG - size) / (BIG - SMALL)));
  if (presence * getLength(head) < MIN_LENGTH) return undefined;
  const radius = size / 2;
  return getDropOutline([
    { radius, x: 0, y: 0 },
    ...followers.map(({ x, y }, index) => ({
      radius: radius * (SHARES[index] ?? 0),
      x: (x - head.x) * presence,
      y: (y - head.y) * presence,
    })),
  ]);
}

function getLength(head: Point) {
  const end = followers.at(-1) ?? head;
  return Math.hypot(head.x - end.x, head.y - end.y);
}
