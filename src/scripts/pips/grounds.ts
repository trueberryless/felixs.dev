import type { Point } from "@/lib/dot-outline";
import { getMeadowLevel } from "@/lib/land";
import type { Island } from "@/lib/world";

// Pips are drawn inside of what they belong to, the sky or an island, so the
// browser moves both together and no script runs while scrolling.

/** Long enough for all events of one frame. */
const ORIGIN_MS = 8;
/** Pips this close above the meadow fall down on it. */
const ABOVE = 260;
const SVG = "http://www.w3.org/2000/svg";

export class Ground {
  readonly element = document.createElement("div");
  readonly goo = document.createElementNS(SVG, "path");
  readonly host: HTMLElement;
  readonly island: Island | undefined;
  #measured = Number.NEGATIVE_INFINITY;
  #origin: Point = { x: 0, y: 0 };

  constructor(host: HTMLElement, island?: Island) {
    this.host = host;
    this.island = island;
    this.element.className = "pips-ground";
    this.element.setAttribute("aria-hidden", "true");
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("class", "pip-goo");
    svg.setAttribute("width", "1");
    svg.setAttribute("height", "1");
    svg.append(this.goo);
    this.element.append(svg);
    host.append(this.element);
  }

  /** Where its top left corner is on screen. */
  get origin(): Point {
    const now = performance.now();
    if (now - this.#measured > ORIGIN_MS) {
      const { x, y } = this.element.getBoundingClientRect();
      this.#origin = { x, y };
      this.#measured = now;
    }
    return this.#origin;
  }

  get width() {
    return this.host.clientWidth;
  }

  /** Between these, Pips are whole on the screen. */
  get edges() {
    const room = Math.max(34, this.width * 0.04);
    return { from: room, to: this.width - room };
  }

  /** How far down the grass is at a spot, if this is an island. */
  getFloor(x: number): number | undefined {
    if (!this.island) return undefined;
    const share = Math.max(0, Math.min(1, x / this.width));
    return getMeadowLevel(this.island, share);
  }

  /** Whether a point on screen is over this island. */
  covers(point: Point): boolean {
    const { x, y } = this.toLocal(point);
    return (
      x > this.width * 0.02 &&
      x < this.width * 0.98 &&
      y > -ABOVE &&
      y < this.host.clientHeight
    );
  }

  toLocal({ x, y }: Point): Point {
    return { x: x - this.origin.x, y: y - this.origin.y };
  }

  toScreen({ x, y }: Point): Point {
    return { x: x + this.origin.x, y: y + this.origin.y };
  }
}

/** Only Pips around the screen need any work. */
export function isNear({ ground }: { ground: Ground }): boolean {
  if (!ground.island) return true;
  const { y } = ground.origin;
  return y > -700 && y < innerHeight + 200;
}

export function findIslands(): Ground[] {
  return [
    ...document.querySelectorAll<HTMLElement>("[data-island] [data-pips]"),
  ].map((host) => {
    const { island } =
      host.closest<HTMLElement>("[data-island]")?.dataset ?? {};
    return new Ground(host, island as Island);
  });
}
