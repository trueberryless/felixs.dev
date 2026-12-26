import type { Circle, Point } from "@/lib/dot-outline";
import { getStretchTransform, getStretchVector } from "@/lib/dot-shape";
import {
  type Face,
  type Mood,
  getEyePath,
  getFace,
  mixFaces,
} from "@/lib/face";
import { drawOutfits, getOutfits } from "@/lib/outfit";
import {
  type SpringFeel,
  createSpring,
  isResting,
  jumpTo,
  stepSpring,
} from "@/lib/spring";

import type { Ground } from "./grounds";

export const RADIUS = 22;
export const MAX_LEVEL = 3;

const GROW: SpringFeel = { damping: 0.5, frequency: 13 };
const JELLY: SpringFeel = { damping: 0.22, frequency: 21 };
const LEVEL_GROWTH = 0.3;
const BABY_SIZE = 0.58;
/** How long babies take to grow up. */
export const CHILDHOOD_MS = 25_000;
/** How long friends rest after they divided. */
const RECOVERY_MS = 9000;
// A circle that sits on the ground, a little like mochi.
const BODY =
  "M0-22C12.5-22 22-12.5 22 0C22 14 14.5 21 0 21C-14.5 21-22 14-22 0C-22-12.5-12.5-22 0-22Z";
const EYE_GAP = 7.6;
const EYE_HEIGHT = -2.5;
const LOOK_REACH = { x: 5, y: 4 };
const LOOK_DISTANCE = 130;
/** How fast sliding friends slow down, per second. */
export const FRICTION = 2.6;
const GRAVITY = 1900;
const BOUNCE = 0.42;
const EYE_SPEED = 16;

let count = 0;

export interface NewFriend extends Point {
  born: number;
  ground: Ground;
  grown: number;
  level: number;
}

/** One little character: its body, face and the way it moves. */
export class Friend {
  readonly born: number;
  readonly element = document.createElement("div");
  readonly grown: number;
  ground: Ground;
  isHeld = false;
  isAsleep = false;
  level: number;
  /** When someone last played with it. */
  touched = performance.now();
  velocity: Point = { x: 0, y: 0 };
  x: number;
  y: number;

  readonly #cheeks: number[] = [];
  #rested = 0;
  readonly #size = createSpring(1);
  readonly #squash = createSpring();
  #face: Face = getFace("awake");
  #figure!: SVGGElement;
  #eyes!: [SVGPathElement, SVGPathElement];
  #lift = 0;
  #liftSpeed = 0;
  #look: Point = { x: 0, y: 0 };
  #lookTarget: Point = { x: 0, y: 0 };
  #mood: Mood = "awake";
  #moodUntil = 0;
  #outfit = "";
  #outfitLayer!: SVGGElement;

  constructor({ born, ground, grown, level, x, y }: NewFriend) {
    this.born = born;
    this.ground = ground;
    this.grown = grown;
    this.level = level;
    this.x = x;
    this.y = y;
    this.#build();
    jumpTo(this.#size, this.#fullSize);
  }

  get radius() {
    return RADIUS * this.#size.value;
  }

  get circle(): Circle {
    return { radius: this.radius * 0.96, x: this.x, y: this.y - this.#lift };
  }

  /** Whether it has grown enough to live on its own. */
  get isGrown() {
    return this.#size.value > this.#fullSize * 0.8;
  }

  get isMoving() {
    return Math.hypot(this.velocity.x, this.velocity.y) > 8;
  }

  /** Just above its head, for words and hearts. */
  get top(): Point {
    return { x: this.x, y: this.y - this.#lift - this.radius - 18 };
  }

  get isBaby() {
    return Date.now() < this.grown;
  }

  /** Whether it still catches its breath after dividing. */
  get isTired() {
    return performance.now() < this.#rested;
  }

  get #fullSize() {
    const childhood = Math.max(0, this.grown - Date.now()) / CHILDHOOD_MS;
    const age = 1 - (1 - BABY_SIZE) * Math.min(1, childhood);
    return age * (1 + (this.level - 1) * LEVEL_GROWTH);
  }

  rest() {
    this.#rested = performance.now() + RECOVERY_MS;
  }

  /** Grows a little further, if it has not grown up yet. */
  grow() {
    if (this.#size.target > 0) this.#size.target = this.#fullSize;
  }

  /** Moves over to another ground without moving on screen. */
  standOn(ground: Ground) {
    if (ground === this.ground) return;
    const { x, y } = ground.toLocal(this.ground.toScreen(this));
    Object.assign(this, { ground, x, y });
    ground.element.append(this.element);
  }

  growFrom(radius: number) {
    this.#size.value = radius / RADIUS;
    this.#size.target = this.#fullSize;
  }

  shrinkAway() {
    this.#size.target = 0;
  }

  setLevel(level: number) {
    this.level = Math.min(MAX_LEVEL, Math.max(1, level));
    this.#size.target = this.#fullSize;
  }

  feel(mood: Mood, milliseconds: number) {
    this.#mood = mood;
    this.#moodUntil = performance.now() + milliseconds;
  }

  blush(milliseconds: number) {
    this.element.toggleAttribute("data-blushing", true);
    clearTimeout(this.#cheeks.pop());
    this.#cheeks.push(
      window.setTimeout(
        () => this.element.removeAttribute("data-blushing"),
        milliseconds
      )
    );
  }

  /** Wobbles like jelly, flatter first for a positive strength. */
  wobble(strength: number) {
    this.#squash.velocity += strength;
  }

  hop(speed = 260) {
    if (this.#lift > 0 || this.isHeld) return;
    this.#liftSpeed = speed;
    this.wobble(-4);
  }

  dropFrom(height: number) {
    this.#lift = height;
    this.#liftSpeed = 0;
  }

  lookAt(point: Point | undefined) {
    if (!point) {
      this.#lookTarget = { x: 0, y: 0 };
      return;
    }
    const x = point.x - this.x;
    const y = point.y - this.y;
    const distance = Math.hypot(x, y) || 1;
    const share = Math.min(1, distance / LOOK_DISTANCE) / distance;
    this.#lookTarget = {
      x: x * share * LOOK_REACH.x,
      y: y * share * LOOK_REACH.y,
    };
  }

  dress(path: string) {
    const outfit = drawOutfits(getOutfits(path, new Date(), this.born));
    if (outfit === this.#outfit) return;
    this.#outfit = outfit;
    this.#outfitLayer.innerHTML = outfit;
  }

  /** Moves on by some seconds, and tells whether there is more to come. */
  step(seconds: number, now: number): boolean {
    stepSpring(this.#size, GROW, seconds);
    stepSpring(this.#squash, JELLY, seconds);
    this.#fly(seconds);
    const isLooking = this.#stepFace(seconds, now);
    this.#paint();
    return (
      isLooking ||
      this.isHeld ||
      this.isMoving ||
      this.#lift > 0 ||
      now < this.#moodUntil ||
      !isResting(this.#size, 0.002) ||
      !isResting(this.#squash, 0.002)
    );
  }

  #fly(seconds: number) {
    if (!this.isHeld) {
      this.x += this.velocity.x * seconds;
      this.y += this.velocity.y * seconds;
      const slowdown = Math.exp(-FRICTION * seconds);
      this.velocity.x *= slowdown;
      this.velocity.y *= slowdown;
    }
    if (this.#lift <= 0 && this.#liftSpeed <= 0) return;
    this.#liftSpeed -= GRAVITY * seconds;
    this.#lift += this.#liftSpeed * seconds;
    if (this.#lift > 0) return;
    const impact = -this.#liftSpeed;
    this.#lift = 0;
    this.#liftSpeed = impact > 160 ? impact * BOUNCE : 0;
    this.wobble(Math.min(12, impact / 45));
  }

  #stepFace(seconds: number, now: number): boolean {
    const isPassing = now < this.#moodUntil;
    const mood = isPassing ? this.#mood : this.isAsleep ? "asleep" : "awake";
    const target = getFace(mood);
    const share = 1 - Math.exp(-EYE_SPEED * 1.6 * seconds);
    const before = this.#face;
    this.#face = mixFaces(before, target, share);

    const turn = 1 - Math.exp(-EYE_SPEED * seconds);
    const x = (this.#lookTarget.x - this.#look.x) * turn;
    const y = (this.#lookTarget.y - this.#look.y) * turn;
    this.#look = { x: this.#look.x + x, y: this.#look.y + y };

    const change =
      Math.abs(this.#face.width - target.width) +
      Math.abs(this.#face.left[1] - target.left[1]) +
      Math.abs(this.#face.right[1] - target.right[1]);
    return change > 0.05 || Math.hypot(x, y) > 0.01;
  }

  #paint() {
    const { angle, long, short } = getStretchTransform(
      ...getStretch(this.isHeld ? { x: 0, y: 0 } : this.velocity)
    );
    const flat = Math.max(-0.45, Math.min(0.6, this.#squash.value));
    const wide = this.#size.value * (1 + flat);
    const tall = this.#size.value / (1 + flat);
    // Jelly is flattened towards the ground, not towards its middle.
    const sink = 21 * (this.#size.value - tall);
    const turn = (angle * 180) / Math.PI;

    this.element.style.transform = `translate(${this.x.toFixed(2)}px, ${(this.y - this.#lift).toFixed(2)}px)`;
    this.#figure.setAttribute(
      "transform",
      `translate(0 ${sink.toFixed(2)}) rotate(${turn.toFixed(2)}) scale(${long.toFixed(3)} ${short.toFixed(3)}) rotate(${(-turn).toFixed(2)}) scale(${wide.toFixed(4)} ${tall.toFixed(4)})`
    );
    const y = EYE_HEIGHT + this.#look.y;
    const [left, right] = this.#eyes;
    left.setAttribute(
      "d",
      getEyePath(this.#face.left, this.#look.x - EYE_GAP, y)
    );
    right.setAttribute(
      "d",
      getEyePath(this.#face.right, this.#look.x + EYE_GAP, y)
    );
    for (const eye of this.#eyes)
      eye.setAttribute("stroke-width", this.#face.width.toFixed(2));
  }

  #build() {
    const mask = `friend-eyes-${count++}`;
    this.element.className = "friend";
    this.element.innerHTML = `
      <div class="friend-breath" style="animation-delay: ${-Math.random() * 3}s">
        <svg width="1" height="1">
          <mask id="${mask}" maskUnits="userSpaceOnUse" x="-30" y="-30" width="60" height="60">
            <rect x="-30" y="-30" width="60" height="60" fill="#fff" />
            <g fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round"><path /><path /></g>
          </mask>
          <g data-figure>
            <path class="friend-body" d="${BODY}" mask="url(#${mask})" data-dot="rest" />
            <g class="friend-cheeks"><ellipse cx="-14" cy="6" rx="3.4" ry="2.2" /><ellipse cx="14" cy="6" rx="3.4" ry="2.2" /></g>
            <g class="friend-outfit"></g>
          </g>
        </svg>
      </div>`;
    const [left, right] =
      this.element.querySelectorAll<SVGPathElement>("mask path");
    const figure = this.element.querySelector<SVGGElement>("[data-figure]");
    const outfit = this.element.querySelector<SVGGElement>(".friend-outfit");
    if (!left || !right || !figure || !outfit) return;
    this.#eyes = [left, right];
    this.#figure = figure;
    this.#outfitLayer = outfit;
  }
}

function getStretch({ x, y }: Point): [number, number] {
  const stretch = getStretchVector(x, y);
  return [stretch.x, stretch.y];
}
