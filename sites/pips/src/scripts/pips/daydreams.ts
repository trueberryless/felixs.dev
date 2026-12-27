import type { Colony } from ".";
import { isNear } from "./grounds";
import { getGuests } from "./guests";
import type { Pip } from "./pip";
import { puff, say } from "./puffs";
import { getCampfire } from "./together";

// What Pips do on their own: blink, look around, go for a walk, hum, chat,
// fall asleep and grow a flower.

const TICK_MS = 1000;
const TIRED_MS = 45_000;
/** This close to a campfire, Pips stay and hum. */
const COSY = 105;
const CHAT_DISTANCE = 130;
/** Nobody goes for a walk where someone else is standing. */
const STROLL_ROOM = 125;
const GREETINGS = ["hi", "psst", "hehe", "la la", "!"];

export function startDaydreams(colony: Colony) {
  let ticks = 0;

  setInterval(() => {
    const { pips } = colony;
    if (document.hidden || pips.length === 0) return;
    ticks++;
    const visible = pips.filter((pip) => isNear(pip));
    for (const pip of visible) dream(colony, pip, ticks);
    chat(colony, visible);
  }, TICK_MS);
}

function dream(colony: Colony, pip: Pip, ticks: number) {
  const { wake } = colony;
  pip.grow();
  pip.dress(location.pathname);
  if (performance.now() - pip.touched > TIRED_MS) pip.isAsleep = true;
  if (pip.isAsleep) {
    if (ticks % 3 === 0) puff(pip, "sleep");
    wake();
    return;
  }

  // At a random moment of the second, so they never blink in step.
  setTimeout(() => {
    if (pip.isHeld || !pip.element.isConnected) return;
    const chance = Math.random();
    if (chance < 0.3) pip.feel("blink", 110);
    else if (chance < 0.33) pip.feel("wink", 450);
    else if (chance < 0.36) pip.hop(200);
    else if (chance < 0.46 && pip.ground.island && !pip.isBusy)
      stroll(colony, pip);
    else if (chance < 0.52) {
      pip.lookAt({
        x: pip.x + (Math.random() - 0.5) * 400,
        y: pip.y + (Math.random() - 0.5) * 200,
      });
    } else if (chance < 0.56 && location.pathname.startsWith("/music")) {
      pip.feel("happy", 900);
      pip.wobble(3);
      puff(pip, "note");
    }
    wake();
  }, Math.random() * TICK_MS);
}

/** A little walk, and rather towards a campfire than away from it. */
function stroll({ pips }: Colony, pip: Pip) {
  const fire = getCampfire(pip.ground);
  const way =
    fire !== undefined && Math.random() < 0.7
      ? Math.sign(fire - pip.x)
      : Math.sign(Math.random() - 0.5);
  if (fire !== undefined && Math.abs(fire - pip.x) < COSY) {
    pip.feel("happy", 1600);
    pip.wobble(2.5);
    puff(pip, "note");
    return;
  }
  const isInTheWay = [...pips, ...getGuests()].some((other) => {
    const x = other === pip ? undefined : other.getPlace(pip.ground);
    const ahead = x === undefined ? -1 : (x - pip.x) * way;
    return ahead > 0 && ahead < STROLL_ROOM;
  });
  if (isInTheWay) return;
  pip.velocity = { x: way * (50 + Math.random() * 90), y: -210 };
}

/** Two that sit close together sometimes have something to say. */
function chat({ wake }: Colony, pips: Pip[]) {
  if (Math.random() > 0.12) return;
  const speaker = pick(pips.filter(({ isAsleep }) => !isAsleep));
  const listener = pips.find(
    (pip) =>
      pip !== speaker &&
      pip.ground === speaker?.ground &&
      !pip.isAsleep &&
      Math.hypot(pip.x - speaker.x, pip.y - speaker.y) < CHAT_DISTANCE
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

function pick<T>(items: T[]): T | undefined {
  return items[Math.floor(Math.random() * items.length)];
}
