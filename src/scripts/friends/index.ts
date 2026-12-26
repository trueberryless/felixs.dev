import type { Circle, Point } from "@/lib/dot-outline";
import { getGooPath } from "@/lib/goo";
import { pickOpenSpot } from "@/lib/open-spot";

import { adoptStyles } from "../adopt-styles";
import { isDotEnabled, onDotPreferenceChange } from "../dot/preference";
import { keepOnScreen, spread } from "./crowd";
import { startDaydreams } from "./daydreams";
import {
  CHILDHOOD_MS,
  FRICTION,
  Friend,
  MAX_LEVEL,
  type NewFriend,
  RADIUS,
} from "./friend";
import { Ground, findHost, getGroundKey, watchStage } from "./grounds";
import { loadFriends, onFriendsSentHome, saveFriends } from "./memory";
import { watchPlay } from "./play";
import { puff, say } from "./puffs";
import { isFreeSpot } from "./spot";

import styles from "@/styles/friends.css?inline";

// The dot grows into a little friend when it rests, and pinches off when the
// pointer moves on. Friends stay where they are left and like to be played
// with. Everything here is decoration, so it is hidden from screen readers.

const MAX_FRIENDS = 12;
const DOT_RADIUS = 7;
const DOT_REACH = 115;
/** How far friends pull apart before the goo between them snaps. */
const REACH = 2.1;
/** Goo snaps after a while, even if nobody pulls. */
const BOND_MS = 2000;
const WINK_AFTER_MS = 620;
/** How far babies land from their parent. */
const LEAPS = [88, 122, 158];
/** Parents only give way a little, so a pair does not look mirrored. */
const RECOIL = 0.12;

/** Two drops that were one, or are about to be. */
interface Bond {
  a: Friend;
  /** The other friend, or the pointer. */
  b: Friend | undefined;
  isMerging: boolean;
  since: number;
}

export interface Colony {
  readonly friends: Friend[];
  divide: (friend: Friend) => void;
  drop: () => void;
  merge: (friend: Friend, into: Friend) => void;
  save: () => void;
  settle: (friend: Friend) => void;
  wake: () => void;
}

const friends: Friend[] = [];
const grounds = new Map<string, Ground>();
let bonds: Bond[] = [];
let leaving: Friend[] = [];
/** The one the dot has turned into, until the pointer moves on. */
let resting: Friend | undefined;
let pointer: Point | undefined;
let path = location.pathname;
let stopWatching: (() => void) | undefined;
let frame = 0;
let last = 0;

const colony: Colony = { divide, drop, friends, merge, save, settle, wake };

/** Turns the resting dot into a friend, if there is room for one. */
export function rise(at: Point): boolean {
  if (friends.length >= MAX_FRIENDS || !isFreeSpot(at)) return false;
  const friend = addAt(at);
  if (!friend) return false;
  friend.growFrom(DOT_RADIUS);
  resting = friend;
  setTimeout(() => {
    if (resting !== friend) return;
    friend.feel("wink", 520);
    friend.wobble(2.5);
    wake();
  }, WINK_AFTER_MS);
  wake();
  return true;
}

/** Lets the dot go again and tells where and how big it starts. */
export function release(): (Point & { size: number }) | undefined {
  const friend = resting;
  resting = undefined;
  if (!friend) return undefined;

  const at = friend.ground.toScreen(friend);
  if (!friend.isGrown) {
    remove(friend);
    return { ...at, size: friend.radius * 2 };
  }
  bond(friend, undefined);
  friend.wobble(-3);
  friend.touched = performance.now();
  save();
  wake();
  return { ...at, size: DOT_RADIUS * 2 };
}

function getGround(key: string): Ground | undefined {
  const known = grounds.get(key);
  if (known?.element.isConnected) return known;
  const host = findHost(key);
  if (!host) return undefined;
  const ground = new Ground(key, host);
  ground.element.hidden = !isDotEnabled();
  grounds.set(key, ground);
  return ground;
}

function addAt(at: Point): Friend | undefined {
  const ground = getGround(getGroundKey(at));
  const now = Date.now();
  return (
    ground &&
    add({ ...ground.toLocal(at), born: now, ground, grown: now, level: 1 })
  );
}

function add(from: NewFriend): Friend {
  const friend = new Friend(from);
  friend.dress(path);
  friends.push(friend);
  friend.ground.element.append(friend.element);
  return friend;
}

function remove(friend: Friend) {
  friend.element.remove();
  const index = friends.indexOf(friend);
  if (index >= 0) friends.splice(index, 1);
  leaving = leaving.filter((other) => other !== friend);
  bonds = bonds.filter(({ a, b }) => a !== friend && b !== friend);
}

function bond(a: Friend, b: Friend | undefined, isMerging = false) {
  bonds.push({ a, b, isMerging, since: performance.now() });
}

/** Splits a friend into itself and a baby, and a merged one into its parts. */
function divide(friend: Friend) {
  const excuse = getExcuse(friend);
  if (excuse) {
    say(friend, excuse);
    friend.feel(friend.isTired ? "asleep" : "surprised", 700);
    friend.wobble(4);
    wake();
    return;
  }
  const { ground, level, x, y } = friend;
  const push = getPush(friend);
  const part = Math.floor(level / 2);
  const now = Date.now();
  const sibling = add({
    born: now,
    ground,
    grown: part > 0 ? now : now + CHILDHOOD_MS,
    level: Math.max(1, part),
    x,
    y,
  });
  sibling.growFrom(friend.radius * 0.5);
  friend.setLevel(level - part);
  sibling.velocity = push;
  friend.velocity = { x: -push.x * RECOIL, y: -push.y * RECOIL };
  for (const half of [friend, sibling]) {
    half.isAsleep = false;
    half.touched = performance.now();
    half.feel("happy", 1100);
    half.wobble(6);
    half.rest();
  }
  bond(friend, sibling);
  setTimeout(save, 2000);
  wake();
}

/** Why a friend can not divide right now. */
function getExcuse(friend: Friend): string | undefined {
  if (friend.isBaby) return "too little!";
  if (friend.isTired) return "phew…";
  if (friends.length >= MAX_FRIENDS) return "full house!";
  return undefined;
}

/** The way for a baby to an open spot nearby, as its speed at the start. */
function getPush(friend: Friend): Point {
  const { ground } = friend;
  const at = ground.toScreen(friend);
  const first = Math.random() * 2 * Math.PI;
  const spots = LEAPS.flatMap((leap) =>
    Array.from({ length: 14 }, (_, index) => {
      const angle = first + (index / 14) * 2 * Math.PI;
      return {
        x: at.x + Math.cos(angle) * leap,
        y: at.y + Math.sin(angle) * leap,
      };
    })
  );
  const others = friends
    .filter((other) => other.ground === ground)
    .map((other) => ground.toScreen(other));
  const free = spots.filter(isFreeSpot);
  const spot = pickOpenSpot(free.length > 0 ? free : spots, others) ?? at;
  return { x: (spot.x - at.x) * FRICTION, y: (spot.y - at.y) * FRICTION };
}

/** Two friends become a bigger one. */
function merge(friend: Friend, into: Friend) {
  if (into.level >= MAX_LEVEL) return;
  friend.standOn(into.ground);
  friends.splice(friends.indexOf(friend), 1);
  leaving.push(friend);
  bond(into, friend, true);
  friend.shrinkAway();
  into.setLevel(into.level + friend.level);
  into.isAsleep = false;
  into.feel("happy", 1200);
  into.blush(1600);
  into.wobble(7);
  puff(into, "heart");
  save();
  wake();
}

/** A new one falls from the top of the screen. */
function drop() {
  if (friends.length >= MAX_FRIENDS) return;
  const spot = Array.from({ length: 12 }, () => ({
    x: 60 + Math.random() * (innerWidth - 120),
    y: innerHeight * (0.3 + Math.random() * 0.55),
  })).find(isFreeSpot);
  const friend = spot && addAt(spot);
  if (!friend) return;
  friend.dropFrom(spot.y + RADIUS * 2);
  friend.feel("surprised", 700);
  save();
  wake();
}

/** Lets a friend belong to whatever it was put down on. */
function settle(friend: Friend) {
  const ground = getGround(getGroundKey(friend.ground.toScreen(friend)));
  if (ground) friend.standOn(ground);
}

function save() {
  saveFriends(
    path,
    friends
      .filter((friend) => friend !== resting)
      .map(({ born, ground, grown, level, x, y }) => ({
        born,
        ground: ground.key,
        grown,
        level,
        x: Math.round(x - ground.width / 2),
        y: Math.round(y),
      }))
  );
}

function restore() {
  path = location.pathname;
  for (const friend of [...friends, ...leaving]) remove(friend);
  for (const { element } of grounds.values()) element.remove();
  grounds.clear();
  bonds = [];
  resting = undefined;
  for (const { ground: key, x, ...saved } of loadFriends(path)) {
    const ground = getGround(key);
    if (!ground) continue;
    const friend = add({ ...saved, ground, x: x + ground.width / 2 });
    friend.element.toggleAttribute("data-back", true);
  }
  stopWatching?.();
  stopWatching = watchStage(() => {
    for (const ground of grounds.values()) ground.update();
  });
  hideBelowPage();
  wake();
}

function sendHome() {
  for (const friend of friends.splice(0)) {
    friend.feel("happy", 900);
    friend.hop(320);
    puff(friend, "heart");
    leaving.push(friend);
    setTimeout(() => {
      friend.shrinkAway();
      wake();
    }, 450);
  }
  wake();
}

function step(now: number) {
  frame = 0;
  const seconds = last ? Math.min(now - last, 50) / 1000 : 1 / 60;
  last = now;

  const present = friends.filter(({ ground }) => ground.isActive);
  const isCrowded = spread(present, seconds, areMerging);
  let isBusy = isCrowded;
  for (const friend of [...present, ...leaving])
    isBusy = friend.step(seconds, now) || isBusy;
  for (const friend of leaving) if (friend.radius < 1) remove(friend);
  const moving = present.filter(({ isHeld, isMoving }) => isMoving && !isHeld);
  if (moving.length > 0) {
    const { bottom } = document.body.getBoundingClientRect();
    for (const friend of moving) keepOnScreen(friend, bottom);
  }
  drawGoo();

  if (isBusy || bonds.length > 0) wake();
  else {
    last = 0;
    save();
  }
}

function wake() {
  frame ||= requestAnimationFrame(step);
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
    return true;
  });
  for (const [ground, drawn] of paths) ground.goo.setAttribute("d", drawn);
  document.querySelector("#dot")?.toggleAttribute(
    "data-bonded",
    bonds.some(({ b }) => !b)
  );
}

function areMerging(one: Friend, other: Friend) {
  return bonds.some(
    ({ a, b, isMerging }) =>
      isMerging && ((a === one && b === other) || (a === other && b === one))
  );
}

/** Pages can be shorter until their content is there, so some wait for it. */
function hideBelowPage() {
  const { height } = document.body.getBoundingClientRect();
  for (const { element, ground, radius, y } of friends)
    element.hidden =
      ground.host === document.documentElement && y + radius > height;
}

function start() {
  adoptStyles(styles);
  addEventListener(
    "pointermove",
    (event) => {
      pointer = { x: event.clientX, y: event.clientY };
      if (friends.length > 0) wake();
    },
    { passive: true }
  );
  document.addEventListener("astro:after-swap", restore);
  onFriendsSentHome(sendHome);
  onDotPreferenceChange(() => {
    for (const { element } of grounds.values())
      element.hidden = !isDotEnabled();
  });
  new ResizeObserver(hideBelowPage).observe(document.documentElement);

  watchPlay(colony);
  startDaydreams(colony);
  restore();
}

start();
