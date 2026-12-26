import type { Colony } from ".";
import { isDotEnabled } from "../dot/preference";
import type { Friend } from "./friend";
import { puff, say } from "./puffs";

// What friends do on their own: blink, look around, hum, chat, fall asleep,
// grow a flower and, every now and then, become two.

const TICK_MS = 1000;
const TIRED_MS = 45_000;
const CHAT_DISTANCE = 130;
const DIVIDE_MS = { from: 40_000, to: 90_000 };
/** More than this at once is a party, which grows by hand only. */
const ENOUGH = 7;
const GREETINGS = ["hi", "psst", "hehe", "la la", "!"];

export function startDaydreams(colony: Colony) {
  let ticks = 0;
  let nextDivision = getNextDivision();

  setInterval(() => {
    const { friends } = colony;
    if (document.hidden || !isDotEnabled() || friends.length === 0) return;
    ticks++;
    const visible = friends.filter((friend) => isOnScreen(friend));
    for (const friend of visible) dream(colony, friend, ticks);
    chat(colony, visible);

    if (performance.now() < nextDivision) return;
    nextDivision = getNextDivision();
    const parent = pick(
      visible.filter(
        ({ isAsleep, isBaby, isHeld, isTired }) =>
          !isAsleep && !isBaby && !isHeld && !isTired
      )
    );
    if (parent && friends.length < ENOUGH) colony.divide(parent);
  }, TICK_MS);
}

function dream(colony: Colony, friend: Friend, ticks: number) {
  const { wake } = colony;
  friend.grow();
  friend.dress(location.pathname);
  if (performance.now() - friend.touched > TIRED_MS) friend.isAsleep = true;
  if (friend.isAsleep) {
    if (ticks % 3 === 0) puff(friend, "sleep");
    wake();
    return;
  }

  // At a random moment of the second, so they never blink in step.
  setTimeout(() => {
    if (friend.isHeld || !friend.element.isConnected) return;
    const chance = Math.random();
    if (chance < 0.3) friend.feel("blink", 110);
    else if (chance < 0.33) friend.feel("wink", 450);
    else if (chance < 0.36) friend.hop(200);
    else if (chance < 0.4) {
      friend.lookAt({
        x: friend.x + (Math.random() - 0.5) * 400,
        y: friend.y + (Math.random() - 0.5) * 200,
      });
    } else if (chance < 0.43 && location.pathname.startsWith("/music")) {
      friend.feel("happy", 900);
      friend.wobble(3);
      puff(friend, "note");
    }
    wake();
  }, Math.random() * TICK_MS);
}

/** Two that sit close together sometimes have something to say. */
function chat({ wake }: Colony, friends: Friend[]) {
  if (Math.random() > 0.12) return;
  const speaker = pick(friends.filter(({ isAsleep }) => !isAsleep));
  const listener = friends.find(
    (friend) =>
      friend !== speaker &&
      friend.ground === speaker?.ground &&
      !friend.isAsleep &&
      Math.hypot(friend.x - speaker.x, friend.y - speaker.y) < CHAT_DISTANCE
  );
  if (!speaker || !listener) return;
  speaker.lookAt(listener);
  listener.lookAt(speaker);
  speaker.hop(200);
  say(speaker, pick(GREETINGS) ?? "hi");
  setTimeout(() => {
    listener.feel("happy", 900);
    listener.hop(180);
    if (Math.random() < 0.4) puff(listener, "heart");
    wake();
  }, 700);
  wake();
}

function isOnScreen(friend: Friend) {
  const { y } = friend.ground.toScreen(friend);
  return friend.ground.isActive && y > 0 && y < innerHeight;
}

function getNextDivision() {
  const { from, to } = DIVIDE_MS;
  return performance.now() + from + Math.random() * (to - from);
}

function pick<T>(items: T[]): T | undefined {
  return items[Math.floor(Math.random() * items.length)];
}
