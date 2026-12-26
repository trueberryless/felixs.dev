import type { Point } from "@/lib/dot-outline";
import { HUES } from "@/lib/scenery";
import { type Guest, MAX_SAMPLES, type Sample } from "@/lib/visits";

import type { Ground } from "./grounds";
import { Pip } from "./pip";
import { puff, say } from "./puffs";

// Everyone who is on the same page right now flies over the meadow as a Pip
// with wings. The browser tells the others every few seconds which way its
// pointer went, and they replay that, so it looks live with few requests.

const ENDPOINT = "/api/visit";
const VISIT_KEY = "visit";
const ALONE_MS = 8000;
const TOGETHER_MS = 2500;
const SAMPLE_MS = 100;
/** Pointers at the top of the screen are this high above the grass. */
const HEIGHT = 165;
/** Visitors who rest this long sit down in the grass. */
const REST_MS = 3000;
const SPEED = 7;
const SEAT = 58;
const BLINK_MS = 2600;
const LEAVE_MS = 700;
const GREETINGS = ["hello!", "hi there", "hey!", "wheee"];

interface Friend {
  height: number;
  /** Where it stays before its visitor moves. */
  home: number;
  /** Keeps two with the same way apart. */
  aside: number;
  last: Sample | undefined;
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

/** Moves on to the visitors of another page. */
export function visit(next: Ground | undefined) {
  leave();
  for (const { pip } of friends.values()) pip.element.remove();
  friends.clear();
  samples = [];
  ground = next;
  void meet();
}

export function watchGuests() {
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
    for (const { pip } of friends.values())
      if (Math.random() < 0.6) pip.feel("blink", 110);
    if (friends.size > 0 && !document.hidden) wake();
  }, BLINK_MS);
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

function welcome({ guests }: { guests: Guest[] }, here: Ground) {
  const now = performance.now();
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
  const seed = Number.parseInt(name.slice(4, 8), 16) / 0xff_ff;
  const pip = new Pip({
    born: now,
    ground: here,
    grown: now,
    hue: HUES[tint] ?? 0,
    x: here.width * (0.15 + seed * 0.7),
    y: 0,
  });
  // Its visitor holds it.
  pip.isGuest = true;
  pip.isHeld = true;
  pip.element.dataset.guest = "";
  here.element.append(pip.element);
  const friend: Friend = {
    aside: (seed - 0.5) * 110,
    height: reducedMotion.matches ? 0 : HEIGHT * 1.6,
    home: pip.x,
    last: undefined,
    moved: performance.now(),
    pip,
    time: 0,
    way: [],
  };
  friends.set(name, friend);
  setTimeout(() => {
    pip.feel("happy", 1400);
    say(pip, GREETINGS[Math.floor(seed * GREETINGS.length)] ?? "hi");
    wake();
  }, 1300);
  return friend;
}

function depart(name: string, { pip }: Friend) {
  friends.delete(name);
  puff(pip, "heart");
  pip.element.dataset.gone = "";
  setTimeout(() => pip.element.remove(), LEAVE_MS);
}

/** The visitors who sit in the grass, so the others can make room. */
export function getSitting(): Pip[] {
  return [...friends.values()]
    .filter(({ height }) => height < 30)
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
  for (const friend of friends.values())
    isAwake = follow(friend, seconds, now) || isAwake;
  if (isAwake) wake();
  else before = 0;
}

/** Goes where the visitor went, and tells whether there is more to come. */
function follow(friend: Friend, seconds: number, now: number): boolean {
  const { pip, way } = friend;
  while (way[0] && way[0].time <= now) {
    friend.last = way.shift();
    friend.moved = now;
    if (friend.last?.isTap) {
      pip.feel("happy", 900);
      pip.hop(280);
      puff(pip, "heart");
    }
  }

  const { last } = friend;
  const isResting = now - friend.moved > REST_MS;
  const x = last ? (0.05 + last.x * 0.9) * pip.ground.width : friend.home;
  const height =
    isResting || !last || reducedMotion.matches
      ? 0
      : Math.max(0, 1 - last.y / 0.9) * HEIGHT;
  const share = reducedMotion.matches ? 1 : 1 - Math.exp(-SPEED * seconds);
  const isCrowded = stepAside(friend, seconds);
  const left = { x: x + friend.aside - pip.x, y: height - friend.height };
  pip.x += left.x * share;
  friend.height += left.y * share;
  pip.land();
  pip.y -= friend.height;
  pip.element.toggleAttribute("data-flying", friend.height > 5);
  pip.lookAt(pointer && pip.ground.toLocal(pointer));
  const isMoving = Math.hypot(left.x, left.y) > 0.4;
  const isBusy = pip.step(seconds, now);
  return isBusy || isCrowded || isMoving || way.length > 0 || !isResting;
}

/** Visitors who sit on the same spot move apart. */
function stepAside(friend: Friend, seconds: number): boolean {
  for (const other of friends.values()) {
    if (other === friend) return false;
    const gap = friend.pip.x - other.pip.x;
    if (Math.abs(gap) > SEAT || friend.height + other.height > SEAT) continue;
    friend.aside += (gap < 0 ? -1 : 1) * SEAT * 2 * seconds;
    return true;
  }
  return false;
}

function getId() {
  const known = sessionStorage.getItem(VISIT_KEY);
  if (known) return known;
  const id = crypto.randomUUID();
  sessionStorage.setItem(VISIT_KEY, id);
  return id;
}
