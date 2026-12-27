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

const GROW: SpringFeel = { damping: 0.5, frequency: 13 };
const JELLY: SpringFeel = { damping: 0.22, frequency: 21 };
const BABY_SIZE = 0.58;
/** How long babies take to grow up. */
export const CHILDHOOD_MS = 25_000;
/** How long pips rest after they divided. */
const RECOVERY_MS = 9000;
// A circle that sits on the ground, a little like mochi.
const BODY =
  "M0-22C12.5-22 22-12.5 22 0C22 14 14.5 21 0 21C-14.5 21-22 14-22 0C-22-12.5-12.5-22 0-22Z";
const EYE_GAP = 7.6;
const EYE_HEIGHT = -2.5;
const LOOK_REACH = { x: 5, y: 4 };
const LOOK_DISTANCE = 130;
/** How fast sliding pips slow down, per second. */
const FRICTION = 2.6;
const GRAVITY = 1900;
const BOUNCE = 0.42;
const EYE_SPEED = 16;

export interface NewPip extends Point {
  born: number;
  /** How far down the slope it stands, in pixels. */
  depth?: number;
  ground: Ground;
  grown: number;
  hue: number;
  /** Its name in the shared world, once it lives there. */
  worldId?: string | undefined;
}

/** A flight home, to a spot on an island. */
interface Flight {
  done: () => void;
  from: Point;
  ground: Ground;
  milliseconds: number;
  start: number;
  x: number;
}

/** One little character: its body, face and the way it moves. */
export class Pip {
  readonly born: number;
  readonly element = document.createElement("div");
  readonly grown: number;
  ground: Ground;
  readonly depth: number;
  /** Whether it stands for someone who is visiting right now. */
  isGuest = false;
  isHeld = false;
  isAsleep = false;
  worldId: string | undefined;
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
  #flight: Flight | undefined;
  #eyes!: [SVGPathElement, SVGPathElement];
  #lift = 0;
  #liftSpeed = 0;
  #look: Point = { x: 0, y: 0 };
  #lookTarget: Point = { x: 0, y: 0 };
  #mood: Mood = "awake";
  #moodUntil = 0;
  #outfit = "";
  #outfitLayer!: SVGGElement;

  constructor({ born, depth, ground, grown, hue, worldId, x, y }: NewPip) {
    this.born = born;
    this.depth = depth ?? 20 + Math.random() * 34;
    this.ground = ground;
    this.grown = grown;
    this.worldId = worldId;
    this.element.style.color = `oklch(0.74 0.14 ${hue})`;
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

  /** Whether it is on its way or in someone's hand. */
  get isBusy() {
    return this.isHeld || this.#flight !== undefined;
  }

  /** Where it stands on a ground, or is about to land there. */
  getPlace(ground: Ground): number | undefined {
    if (this.#flight?.ground === ground) return this.#flight.x;
    return this.ground === ground ? this.x : undefined;
  }

  /** Where its middle is while it stands on the grass. */
  get #standing(): number | undefined {
    const floor = this.ground.getFloor(this.x);
    return floor === undefined
      ? undefined
      : floor + this.depth - this.radius * 0.94;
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
    return age;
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
    if (this.#lift > 0 || (this.isHeld && !this.isGuest)) return;
    this.#liftSpeed = speed;
    this.wobble(-4);
  }

  /** Flies to a spot on an island on small wings. */
  flyTo(ground: Ground, x: number, done: () => void) {
    const from = this.ground.toScreen(this);
    const to = ground.toScreen({ x, y: ground.getFloor(x) ?? 0 });
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    this.#flight = {
      done,
      from: { x: this.x, y: this.y },
      ground,
      milliseconds: Math.max(1100, Math.min(4200, 700 + distance * 2.6)),
      start: performance.now(),
      x,
    };
    this.isAsleep = false;
    this.element.toggleAttribute("data-flying", true);
  }

  /** Puts it on the grass right away. */
  land() {
    this.y = this.#standing ?? this.y;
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
    this.#move(seconds, now);
    const isLooking = this.#stepFace(seconds, now);
    this.#paint();
    return (
      isLooking ||
      (this.isBusy && !this.isGuest) ||
      this.isMoving ||
      this.#lift > 0 ||
      now < this.#moodUntil ||
      !isResting(this.#size, 0.002) ||
      !isResting(this.#squash, 0.002)
    );
  }

  #move(seconds: number, now: number) {
    if (this.#flight) this.#fly(this.#flight, now);
    else if (!this.isHeld) {
      if (this.ground.island) this.#walk(seconds);
      else this.#drift(seconds);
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

  #drift(seconds: number) {
    this.x += this.velocity.x * seconds;
    this.y += this.velocity.y * seconds;
    const slowdown = Math.exp(-FRICTION * seconds);
    this.velocity.x *= slowdown;
    this.velocity.y *= slowdown;
  }

  /** Falls down to the grass, bounces and rolls out. */
  #walk(seconds: number) {
    this.x += this.velocity.x * seconds;
    const floor = this.#standing ?? this.y;
    const isInAir = this.y < floor - 1 || this.velocity.y < 0;
    this.velocity.x *= Math.exp(-(isInAir ? 0.7 : 5) * seconds);
    if (!isInAir) {
      this.y = floor;
      this.velocity.y = 0;
      return;
    }
    this.velocity.y += GRAVITY * seconds;
    this.y += this.velocity.y * seconds;
    if (this.y < floor) return;
    const impact = this.velocity.y;
    this.y = floor;
    this.velocity.y = impact > 240 ? -impact * BOUNCE : 0;
    this.wobble(Math.min(12, impact / 60));
  }

  #fly(flight: Flight, now: number) {
    const { done, from, ground, milliseconds, start, x } = flight;
    const share = Math.min(1, (now - start) / milliseconds);
    const eased = share * share * (3 - 2 * share);
    const floor = (ground.getFloor(x) ?? 0) + this.depth - this.radius * 0.94;
    const to = this.ground.toLocal(ground.toScreen({ x, y: floor }));
    const sway = Math.sin(share * Math.PI * 3.5) * 26 * (1 - share);
    this.x = from.x + (to.x - from.x) * eased + sway;
    this.y = from.y + (to.y - from.y) * eased - Math.sin(share * Math.PI) * 46;
    if (share < 1) return;
    this.#flight = undefined;
    this.element.removeAttribute("data-flying");
    this.velocity = { x: 0, y: 0 };
    this.standOn(ground);
    this.wobble(7);
    done();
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
    this.element.className = "pip";
    this.element.innerHTML = `
      <div class="pip-breath" style="animation-delay: ${-Math.random() * 3}s">
        <svg width="1" height="1">
          <g data-figure>
            <g class="pip-wings"><path d="M-17-4C-34-22-46-16-41-4C-48 0-40 10-19 6Z" /><path d="M17-4C34-22 46-16 41-4C48 0 40 10 19 6Z" /></g>
            <path class="pip-body" d="${BODY}" data-dot="rest" />
            <g class="pip-eyes"><path /><path /></g>
            <g class="pip-cheeks"><ellipse cx="-14" cy="6" rx="3.4" ry="2.2" /><ellipse cx="14" cy="6" rx="3.4" ry="2.2" /></g>
            <g class="pip-outfit"></g>
            <ellipse class="pip-halo" cx="0" cy="-33" rx="12" ry="3.6" />
          </g>
        </svg>
      </div>`;
    const [left, right] =
      this.element.querySelectorAll<SVGPathElement>(".pip-eyes path");
    const figure = this.element.querySelector<SVGGElement>("[data-figure]");
    const outfit = this.element.querySelector<SVGGElement>(".pip-outfit");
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
