import type { Point } from "@/lib/dot-outline";
import { findPlace, getAir, spaceOut } from "@/lib/places";
import { HUES } from "@/lib/scenery";
import { type Guest, MAX_SAMPLES, type Sample } from "@/lib/visits";
import { withBase } from "@felixs.dev/shared/paths";

import type { Colony } from ".";
import type { Ground } from "./grounds";
import { Pip, RADIUS } from "./pip";
import { puff, say } from "./puffs";

// Everyone who is on the same page right now flies over the meadow as a Pip
// with wings. The browser tells the others every few seconds which way its
// pointer went, and they replay that, so it looks live with few requests.

const ENDPOINT = withBase("/api/visit");
const VISIT_KEY = "visit";
const ALONE_MS = 8000;
const TOGETHER_MS = 2500;
const SAMPLE_MS = 100;
/** Pointers at the top of the screen are this high above the grass. */
const HEIGHT = 165;
/** Visitors who rest this long sit down in the grass. */
const REST_MS = 3000;
const SPEED = 7;
/** They land gently, and never two at the same time. */
const LANDING_SPEED = 2.2;
const LANDING_MS = 2600;
const BETWEEN_LANDINGS_MS = 650;
/** More would be a crowd, so each needs this much of the meadow. */
const WIDTH_PER_GUEST = 190;
const IDLE_MS = 1700;
const LEAVE_MS = 700;
const GREETINGS = ["hello!", "hi there", "hey!", "wheee"];

interface Friend {
  height: number;
  /** When it comes in for a landing. */
  arrival: number;
  last: Sample | undefined;
  /** Where it sits while its visitor rests. */
  seat: number | undefined;
  /** When the last thing it did was. */
  moved: number;
  pip: Pip;
  /** What is still to be replayed, with the time to do so. */
  way: Sample[];
  time: number;
}

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const friends = new Map<string, Friend>();
let ground: Ground | undefined;
let samples: Sample[] = [];
let since = 0;
let timer = 0;
let frame = 0;
let before = 0;
let pointer: Point | undefined;
let colony: Colony | undefined;
let nextLanding = 0;

/** Moves on to the visitors of another page. */
export function visit(next: Ground | undefined) {
  leave();
  for (const { pip } of friends.values()) pip.element.remove();
  friends.clear();
  samples = [];
  nextLanding = 0;
  ground = next;
  void meet();
}

export function watchGuests(home: Colony) {
  colony = home;
  addEventListener(
    "pointermove",
    (event) => {
      pointer = { x: event.clientX, y: event.clientY };
      note(event, false);
      if (friends.size > 0) wake();
    },
    { passive: true }
  );
  addEventListener("pointerdown", (event) => note(event, true), {
    passive: true,
  });
  addEventListener("pagehide", leave);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) leave();
    else void meet();
  });
  setInterval(() => {
    if (document.hidden) return;
    // Everyone in their own time, so they never do the same at once.
    for (const friend of friends.values())
      setTimeout(() => idle(friend), Math.random() * IDLE_MS);
  }, IDLE_MS);
}

function idle(friend: Friend) {
  const { pip } = friend;
  if (!pip.element.isConnected) return;
  // Someone who can't make room may sit too close, so it moves on.
  if (friend.seat !== undefined && isCramped(friend)) {
    friend.seat = findSeat(pip.ground, friend.seat, friend);
    pip.hop(220);
  }
  const chance = Math.random();
  if (chance < 0.42) pip.feel("blink", 110);
  else if (chance < 0.46) pip.feel("wink", 450);
  else if (chance < 0.54) pip.hop(150 + Math.random() * 90);
  else if (chance < 0.6) pip.wobble(2 + Math.random() * 2);
  wake();
}

function note({ clientX, clientY }: PointerEvent, isTap: boolean) {
  const now = performance.now();
  if (samples.length === 0) since = now;
  const last = samples.at(-1);
  const time = Math.round(now - since);
  if (samples.length >= MAX_SAMPLES) return;
  if (!isTap && last && time - last.time < SAMPLE_MS) return;
  samples.push({
    isTap,
    time,
    x: getShare(clientX, innerWidth),
    y: getShare(clientY, innerHeight),
  });
}

function getShare(value: number, whole: number) {
  return Number(Math.max(0, Math.min(1, value / whole)).toFixed(3));
}

function leave() {
  clearTimeout(timer);
  if (!ground?.island) return;
  navigator.sendBeacon(
    ENDPOINT,
    new Blob(
      [JSON.stringify({ id: getId(), isLeaving: true, place: ground.island })],
      { type: "application/json" }
    )
  );
}

/** Tells where this visitor went and finds out where the others did. */
async function meet() {
  clearTimeout(timer);
  const here = ground;
  if (!here?.island || document.hidden) return;
  const way = samples;
  samples = [];
  try {
    const response = await fetch(ENDPOINT, {
      body: JSON.stringify({ id: getId(), place: here.island, way }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });
    if (response.ok && here === ground)
      welcome((await response.json()) as { guests: Guest[] }, here);
  } catch {
    // Whoever is offline plays alone.
  }
  if (here !== ground) return;
  clearTimeout(timer);
  timer = window.setTimeout(meet, friends.size > 0 ? TOGETHER_MS : ALONE_MS);
}

function welcome({ guests: all }: { guests: Guest[] }, here: Ground) {
  const now = performance.now();
  const guests = all.slice(0, Math.floor(here.width / WIDTH_PER_GUEST));
  for (const { name, time, tint, way } of guests) {
    const known = friends.get(name) ?? arrive(name, tint, here);
    if (known.time === time) continue;
    known.time = time;
    known.way.push(
      ...way.map((sample) => ({ ...sample, time: now + sample.time }))
    );
  }
  const present = new Set(guests.map(({ name }) => name));
  for (const [name, friend] of friends)
    if (!present.has(name)) depart(name, friend);
  wake();
}

function arrive(name: string, tint: number, here: Ground): Friend {
  const now = Date.now();
  const arrival = Math.max(performance.now(), nextLanding);
  nextLanding = arrival + BETWEEN_LANDINGS_MS * (0.6 + Math.random());
  const wish = here.width * Math.random();
  const seat = findSeat(here, wish);
  const pip = new Pip({
    born: now,
    ground: here,
    grown: now,
    hue: HUES[tint] ?? 0,
    x: seat + (Math.random() - 0.5) * 90,
    y: 0,
  });
  // Its visitor holds it.
  pip.isGuest = true;
  pip.isHeld = true;
  pip.element.dataset.guest = "";
  pip.element.hidden = true;
  here.element.append(pip.element);
  const friend: Friend = {
    arrival,
    height: reducedMotion.matches ? 0 : HEIGHT * (1.5 + Math.random()),
    last: undefined,
    moved: arrival - REST_MS,
    pip,
    seat,
    time: 0,
    way: [],
  };
  friends.set(name, friend);
  const words = GREETINGS[Math.floor(Math.random() * GREETINGS.length)] ?? "hi";
  setTimeout(
    () => {
      if (!pip.element.isConnected) return;
      pip.feel("happy", 1400);
      say(pip, words);
      wake();
    },
    arrival - performance.now() + 1500 + Math.random() * 1200
  );
  return friend;
}

function isCramped({ pip }: Friend): boolean {
  return [...(colony?.pips ?? []), ...getGuests()].some((other) => {
    const x = other === pip ? undefined : other.getPlace(pip.ground);
    return x !== undefined && Math.abs(x - pip.x) < RADIUS * 2 + 4;
  });
}

/** Everybody sits somewhere else, however close their pointers are. */
function findSeat(here: Ground, wish: number, own?: Friend): number {
  const seats = [...friends.values()].flatMap((friend) =>
    friend === own ? [] : (friend.seat ?? friend.pip.x)
  );
  const residents = (colony?.pips ?? []).flatMap(
    (pip) => pip.getPlace(here) ?? []
  );
  return findPlace(here.edges, wish, [...seats, ...residents]);
}

function depart(name: string, { pip }: Friend) {
  friends.delete(name);
  puff(pip, "heart");
  pip.element.dataset.gone = "";
  setTimeout(() => pip.element.remove(), LEAVE_MS);
}

/** Everyone who is visiting, wherever they are right now. */
export function getGuests(): Pip[] {
  return [...friends.values()].map(({ pip }) => pip);
}

/** The visitors who sit in the grass, so the others can make room. */
export function getSitting(): Pip[] {
  return [...friends.values()]
    .filter(({ height, pip }) => height < 30 && !pip.element.hidden)
    .map(({ pip }) => pip);
}

function wake() {
  frame ||= requestAnimationFrame(step);
}

function step(now: number) {
  frame = 0;
  const seconds = before ? Math.min(now - before, 50) / 1000 : 1 / 60;
  before = now;
  let isAwake = false;
  const present: Friend[] = [];
  for (const friend of friends.values()) {
    if (now < friend.arrival) isAwake = true;
    else present.push(friend);
  }
  for (const friend of present) replay(friend, now);
  const targets = getTargets(present);
  for (const [index, friend] of present.entries())
    isAwake = follow(friend, targets[index] ?? 0, seconds, now) || isAwake;
  // The others make room for whoever comes down.
  colony?.wake();
  if (isAwake) wake();
  else before = 0;
}

/** Catches up with what the visitor did in the meantime. */
function replay(friend: Friend, now: number) {
  const { pip, way } = friend;
  pip.element.hidden = false;
  while (way[0] && way[0].time <= now) {
    friend.last = way.shift();
    friend.moved = now;
    friend.seat = undefined;
    if (friend.last?.isTap) {
      pip.feel("happy", 900);
      pip.hop(280);
      puff(pip, "heart");
    }
  }
  if (now - friend.moved > REST_MS)
    friend.seat ??= findSeat(pip.ground, getWish(friend), friend);
}

function getWish({ last, pip }: Friend): number {
  const { from, to } = pip.ground.edges;
  return last ? from + last.x * (to - from) : pip.x;
}

/** Where everyone goes, next to each other even if their pointers are not. */
function getTargets(present: Friend[]): number[] {
  const here = present[0]?.pip.ground;
  if (!here) return [];
  const size = RADIUS * 2;
  return spaceOut(
    present.map((friend) => friend.seat ?? getWish(friend)),
    size + getAir(here.width, present.length, size) / 2,
    here.edges
  );
}

/** Flies on, and tells whether there is more to come. */
function follow(
  friend: Friend,
  target: number,
  seconds: number,
  now: number
): boolean {
  const { last, pip, seat, way } = friend;
  const height =
    seat !== undefined || !last || reducedMotion.matches
      ? 0
      : Math.max(0, 1 - last.y / 0.9) * HEIGHT;
  const left = { x: target - pip.x, y: height - friend.height };
  const speed = now - friend.arrival < LANDING_MS ? LANDING_SPEED : SPEED;
  const share = reducedMotion.matches ? 1 : 1 - Math.exp(-speed * seconds);
  pip.x += left.x * share;
  friend.height += left.y * share;
  pip.land();
  pip.y -= friend.height;
  pip.element.toggleAttribute("data-flying", friend.height > 5);
  pip.lookAt(pointer && pip.ground.toLocal(pointer));
  const isMoving = Math.hypot(left.x, left.y) > 0.4;
  const isBusy = pip.step(seconds, now);
  return isBusy || isMoving || way.length > 0 || seat === undefined;
}

function getId() {
  const known = sessionStorage.getItem(VISIT_KEY);
  if (known) return known;
  const id = crypto.randomUUID();
  sessionStorage.setItem(VISIT_KEY, id);
  return id;
}
