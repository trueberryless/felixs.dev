import type { Circle, Point } from "@/lib/dot-outline";
import { getGooPath } from "@/lib/goo";
import { HUES } from "@/lib/scenery";
import type { Nudge, World } from "@/lib/world";

import { adoptStyles } from "../adopt-styles";
import { keepInside, spread } from "./crowd";
import { startDaydreams } from "./daydreams";
import { watchGarden } from "./garden";
import { Ground, findIslands } from "./grounds";
import { getSitting, visit, watchGuests } from "./guests";
import { CHILDHOOD_MS, type NewPip, Pip, RADIUS } from "./pip";
import { watchPlay } from "./play";
import { puff, say, sparkle } from "./puffs";
import { growRainbow } from "./rainbow";
import { updateScenery, watchScene } from "./scenery";
import { isFreeSpot } from "./spot";
import { startTravels, updateTogether } from "./together";
import { fetchWorld, sendNudge } from "./world-client";

import styles from "@/styles/pips.css?inline";

// The Pips' world. The resting dot turns into a Pip, which flies home to an
// island and lives there for everyone to see. The server decides what grows,
// this only shows it and lets visitors play. All of it is decoration around
// the page, so it is hidden from screen readers.

const MAX_IN_SKY = 6;
const DOT_RADIUS = 7;
const DOT_REACH = 115;
/** How far Pips pull apart before the goo between them snaps. */
const REACH = 2.1;
/** Goo snaps after a while, even if nobody pulls. */
const BOND_MS = 2000;
const WINK_AFTER_MS = 620;
/** How long a Pip looks around before it flies home. */
const HOMESICK_MS = 2600;
const REFRESH_MS = 12_000;
const LEAP = 300;
/** How much of a meadow each Pip needs. */
const WIDTH_PER_PIP = 76;
const ROOM = 86;

/** Two drops that were one. */
interface Bond {
  a: Pip;
  /** The other Pip, or the pointer. */
  b: Pip | undefined;
  since: number;
}

export interface Colony {
  readonly islands: Ground[];
  readonly pips: Pip[];
  readonly sky: Ground;
  cheer: (ground: Ground) => void;
  divide: (pip: Pip) => void;
  drop: () => void;
  findNearestIsland: (at: Point) => { ground: Ground | undefined };
  hug: (pip: Pip, other: Pip) => void;
  isPlaying: () => boolean;
  nudge: (nudge: Nudge) => Promise<void>;
  settle: (pip: Pip) => void;
  wake: () => void;
}

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const pips: Pip[] = [];
let sky = new Ground(document.documentElement);
let islands: Ground[] = [];
let bonds: Bond[] = [];
let leaving: Pip[] = [];
/** The one the dot has turned into, until the pointer moves on. */
let resting: Pip | undefined;
let pointer: Point | undefined;
let world: World | undefined;
let frame = 0;
let last = 0;
let page = 0;
const seenRainbows = new Set<string>();

const colony: Colony = {
  cheer,
  divide,
  drop,
  findNearestIsland,
  hug,
  isPlaying: () => resting !== undefined || pips.some(({ isHeld }) => isHeld),
  get islands() {
    return islands;
  },
  nudge,
  pips,
  settle,
  get sky() {
    return sky;
  },
  wake,
};

/** Turns the resting dot into a Pip, if there is room for one. */
export function rise(at: Point): boolean {
  const inSky = pips.filter(({ ground }) => ground === sky).length;
  if (inSky >= MAX_IN_SKY || !isFreeSpot(at)) return false;
  const pip = addInSky(at);
  pip.element.toggleAttribute("data-ink", true);
  pip.growFrom(DOT_RADIUS);
  resting = pip;
  setTimeout(() => {
    if (resting !== pip) return;
    pip.feel("wink", 520);
    pip.wobble(2.5);
    wake();
  }, WINK_AFTER_MS);
  wake();
  return true;
}

/** Lets the dot go again and tells where and how big it starts. */
export function release(): (Point & { size: number }) | undefined {
  const pip = resting;
  resting = undefined;
  if (!pip) return undefined;

  const at = pip.ground.toScreen(pip);
  if (!pip.isGrown) {
    remove(pip);
    return { ...at, size: pip.radius * 2 };
  }
  bonds.push({ a: pip, b: undefined, since: performance.now() });
  pip.wobble(-3);
  pip.touched = performance.now();
  setTimeout(() => pip.element.removeAttribute("data-ink"), 500);
  setTimeout(() => goHome(pip), HOMESICK_MS);
  wake();
  return { ...at, size: DOT_RADIUS * 2 };
}

function addInSky(at: Point): Pip {
  const now = Date.now();
  const hue = HUES[Math.floor(Math.random() * HUES.length)] ?? 0;
  return add({ ...sky.toLocal(at), born: now, ground: sky, grown: now, hue });
}

function add(from: NewPip): Pip {
  const pip = new Pip(from);
  pip.dress(location.pathname);
  pips.push(pip);
  pip.ground.element.append(pip.element);
  return pip;
}

function remove(pip: Pip) {
  pip.element.remove();
  const index = pips.indexOf(pip);
  if (index !== -1) pips.splice(index, 1);
  leaving = leaving.filter((other) => other !== pip);
  bonds = bonds.filter(({ a, b }) => a !== pip && b !== pip);
}

/** Flies to the nearest island and moves in there. */
function goHome(pip: Pip) {
  if (pip.isBusy || pip.ground !== sky || !pips.includes(pip)) return;
  const { ground } = findNearestIsland(sky.toScreen(pip));
  if (!ground?.island) return;
  const x = getFreePlace(ground, ground.toLocal(sky.toScreen(pip)).x);
  pip.feel("happy", 900);
  pip.flyTo(ground, x, () => {
    sparkle(sky, ground.toScreen(pip), 6);
    moveIn(pip);
  });
  wake();
}

function moveIn({ ground, worldId, x }: Pip) {
  if (!ground.island || worldId) return;
  const share = Math.max(0, Math.min(1, (x / ground.width - 0.06) / 0.88));
  void nudge({ island: ground.island, type: "move-in", x: share });
}

/** A place on the grass near a spot, away from everyone who stands there. */
function getFreePlace(ground: Ground, near: number): number {
  const others = pips.filter((pip) => pip.ground === ground);
  const places = Array.from(
    { length: 17 },
    (_, index) => ground.width * (0.08 + (index / 16) * 0.84)
  );
  const getCost = (place: number) => {
    const nearest = Math.min(
      110,
      ...others.map(({ x }) => Math.abs(x - place))
    );
    return Math.abs(place - near) * 0.6 - nearest * 3 + Math.random() * 30;
  };
  return places.toSorted((a, b) => getCost(a) - getCost(b))[0] ?? near;
}

function findNearestIsland(at: Point): { ground: Ground | undefined } {
  const getDistance = (ground: Ground) => {
    const local = ground.toLocal(at);
    const down = (ground.getFloor(ground.width / 2) ?? 0) - local.y;
    // Rather a bit further down than back up.
    return down > 0 ? down : -down * 1.7;
  };
  return {
    ground: islands.toSorted((a, b) => getDistance(a) - getDistance(b))[0],
  };
}

/** A baby hops out of a Pip. */
function divide(pip: Pip) {
  const excuse = pip.isBaby ? "too little!" : pip.isTired ? "phew…" : undefined;
  if (excuse || !pip.ground.island) {
    if (excuse) say(pip, excuse);
    pip.feel("surprised", 700);
    pip.wobble(4);
    wake();
    return;
  }
  const { ground, x, y } = pip;
  const now = Date.now();
  const way =
    getFreePlace(ground, x + (Math.random() < 0.5 ? -120 : 120)) < x ? -1 : 1;
  const baby = add({
    born: now,
    ground,
    grown: now + CHILDHOOD_MS,
    hue: HUES[Math.floor(Math.random() * HUES.length)] ?? 0,
    x,
    y,
  });
  baby.growFrom(pip.radius * 0.5);
  baby.velocity = { x: way * LEAP, y: -430 };
  for (const half of [pip, baby]) {
    half.touched = performance.now();
    half.feel("happy", 1100);
    half.wobble(6);
    half.rest();
  }
  bonds.push({ a: pip, b: baby, since: performance.now() });
  setTimeout(() => moveIn(baby), 1800);
  wake();
}

function hug(pip: Pip, other: Pip) {
  for (const one of [pip, other]) {
    one.isAsleep = false;
    one.touched = performance.now();
    one.feel("happy", 1500);
    one.blush(1900);
    one.wobble(6);
    puff(one, "heart");
  }
  wake();
}

/** Everyone on an island is happy, for example about a rainbow. */
function cheer(ground: Ground) {
  for (const pip of pips) {
    if (pip.ground !== ground) continue;
    setTimeout(() => {
      pip.isAsleep = false;
      pip.touched = performance.now();
      pip.feel("happy", 1600);
      pip.hop(300);
      wake();
    }, Math.random() * 700);
  }
}

/** A new one falls from the top of the screen. */
function drop() {
  const { ground } = findNearestIsland({
    x: innerWidth / 2,
    y: innerHeight / 2,
  });
  if (!ground) return;
  const x = getFreePlace(ground, ground.width * (0.2 + Math.random() * 0.6));
  const pip = addInSky({ x: ground.toScreen({ x, y: 0 }).x, y: -RADIUS });
  pip.flyTo(ground, x, () => moveIn(pip));
  wake();
}

/** Lets a Pip belong to where it was put down. */
function settle(pip: Pip) {
  const at = pip.ground.toScreen(pip);
  const ground = islands.find((island) => island.covers(at)) ?? sky;
  pip.standOn(ground);
  if (ground === sky) setTimeout(() => goHome(pip), HOMESICK_MS / 2);
  else moveIn(pip);
}

async function nudge(change: Nudge) {
  const from = page;
  const next = await sendNudge(change);
  if (next && from === page) show(next);
}

async function refresh() {
  const from = page;
  const next = await fetchWorld();
  if (next && from === page) show(next);
}

/** Brings the page in line with the world everyone shares. */
function show(next: World) {
  const isFirst = world === undefined;
  world = next;
  updateScenery(next);
  updateTogether(next.together);
  for (const { island, time } of next.rainbows) {
    const key = `${island}-${time}`;
    if (seenRainbows.has(key)) continue;
    seenRainbows.add(key);
    // Everyone who is here sees the rainbows of the others.
    const ground = islands.find((other) => other.island === island);
    if (!isFirst && ground && growRainbow(ground)) cheer(ground);
  }

  const known = new Set(pips.flatMap(({ worldId }) => worldId ?? []));
  const residents = islands.flatMap((ground) =>
    next.pips
      .filter(({ island }) => island === ground.island)
      .slice(-Math.floor(ground.width / WIDTH_PER_PIP))
      .map((resident) => ({ ...resident, ground }))
  );
  for (const { born, ground, id, tint, x } of residents) {
    if (known.has(id)) continue;
    const place = (0.06 + x * 0.88) * ground.width;
    // One that just moved in here gets its name in the shared world.
    const newcomer = pips
      .filter((pip) => pip.ground === ground && !pip.worldId)
      .toSorted((a, b) => Math.abs(a.x - place) - Math.abs(b.x - place))[0];
    if (newcomer) {
      newcomer.worldId = id;
      continue;
    }
    arrive({ born, ground, hue: HUES[tint] ?? 0, id, isFirst, place });
  }

  if (isFirst) for (const ground of islands) makeRoom(ground);

  const alive = new Set(residents.map(({ id }) => id));
  const gone = pips.filter(({ worldId }) => worldId && !alive.has(worldId));
  for (const pip of gone) depart(pip);
  wake();
}

/** Gives everyone who is there already a place of their own. */
function makeRoom(ground: Ground) {
  const there = pips
    .filter((pip) => pip.ground === ground)
    .toSorted((a, b) => a.x - b.x);
  const gap = Math.min(ROOM, (ground.width * 0.88) / there.length);
  let from = ground.width * 0.06;
  for (const [index, pip] of there.entries()) {
    const most = ground.width * 0.94 - gap * (there.length - 1 - index);
    pip.x = Math.min(most, Math.max(from, pip.x));
    pip.land();
    from = pip.x + gap;
  }
}

/** Someone else's Pip: there already, or flying in while we watch. */
function arrive({
  born,
  ground,
  hue,
  id,
  isFirst,
  place,
}: {
  born: number;
  ground: Ground;
  hue: number;
  id: string;
  isFirst: boolean;
  place: number;
}) {
  const from = { born, grown: born, hue, worldId: id };
  const isVisible = ground.origin.y < innerHeight && ground.origin.y > -300;
  if (isFirst || !isVisible || reducedMotion.matches) {
    const pip = add({ ...from, ground, x: place, y: 0 });
    pip.element.toggleAttribute("data-back", true);
    pip.land();
    return;
  }
  const above = sky.toLocal({
    x: ground.toScreen({ x: place, y: 0 }).x + (Math.random() - 0.5) * 300,
    y: -60,
  });
  add({ ...from, ground: sky, ...above }).flyTo(ground, place, () => undefined);
}

function depart(pip: Pip) {
  pips.splice(pips.indexOf(pip), 1);
  leaving.push(pip);
  pip.feel("happy", 900);
  pip.hop(420);
  puff(pip, "heart");
  setTimeout(() => {
    pip.shrinkAway();
    wake();
  }, 380);
}

function step(now: number) {
  frame = 0;
  const seconds = last ? Math.min(now - last, 50) / 1000 : 1 / 60;
  last = now;

  const present = pips.filter(isNear);
  let isAwake = spread([...present, ...getSitting()], seconds);
  for (const pip of [...present, ...leaving])
    isAwake = pip.step(seconds, now) || isAwake;
  for (const pip of leaving) if (pip.radius < 1) remove(pip);
  for (const pip of present) if (pip.isMoving && !pip.isBusy) keepInside(pip);
  drawGoo();

  if (isAwake || bonds.length > 0) wake();
  else last = 0;
}

function wake() {
  frame ||= requestAnimationFrame(step);
}

/** Only islands around the screen need any work. */
export function isNear({ ground }: Pip) {
  if (!ground.island) return true;
  const { y } = ground.origin;
  return y > -700 && y < innerHeight + 200;
}

function drawGoo() {
  if (bonds.length === 0) return;
  const paths = new Map<Ground, string>();
  for (const { a } of bonds) paths.set(a.ground, "");
  const hasDot = document.documentElement.classList.contains("has-dot");
  bonds = bonds.filter(({ a, b, since }) => {
    const other: Circle | undefined =
      b?.circle ??
      (pointer && { ...a.ground.toLocal(pointer), radius: DOT_RADIUS });
    if (!other || (!b && !hasDot) || (b && b.ground !== a.ground)) return false;
    const reach = b ? (a.radius + b.radius) * REACH : DOT_REACH;
    const distance = Math.hypot(other.x - a.x, other.y - a.y);
    if (distance >= reach || performance.now() - since > BOND_MS) {
      a.wobble(5);
      b?.wobble(5);
      return false;
    }
    const drawn = paths.get(a.ground) ?? "";
    paths.set(a.ground, drawn + getGooPath(a.circle, other, reach));
    a.ground.goo.style.fill = b ? a.element.style.color : "var(--text)";
    return true;
  });
  for (const [ground, drawn] of paths) ground.goo.setAttribute("d", drawn);
  document.querySelector("#dot")?.toggleAttribute(
    "data-bonded",
    bonds.some(({ b }) => !b)
  );
}

function openPage() {
  page++;
  for (const pip of [...pips, ...leaving]) remove(pip);
  sky.element.remove();
  sky = new Ground(document.documentElement);
  islands = findIslands();
  visit(islands[0]);
  bonds = [];
  resting = undefined;
  const before = world;
  world = undefined;
  if (islands.length === 0) return;
  // The last look at the world is right enough until the next one is here.
  if (before) show(before);
  void refresh();
}

function start() {
  adoptStyles(styles);
  addEventListener(
    "pointermove",
    (event) => {
      pointer = { x: event.clientX, y: event.clientY };
      if (pips.length > 0) wake();
    },
    { passive: true }
  );
  addEventListener("scroll", wake, { passive: true });
  addEventListener("resize", () => {
    for (const pip of pips) if (!pip.isBusy) keepInside(pip);
    wake();
  });
  document.addEventListener("astro:after-swap", openPage);
  setInterval(() => {
    if (!document.hidden && islands.length > 0) void refresh();
  }, REFRESH_MS);

  watchPlay(colony);
  watchGarden(colony);
  watchGuests();
  watchScene((at) => sparkle(sky, at, 6));
  if (!reducedMotion.matches) {
    startDaydreams(colony);
    startTravels();
  }
  openPage();
}

start();
