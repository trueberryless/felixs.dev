import type { Point } from "@/lib/dot-outline";
import { getGroundLevel } from "@/lib/land";
import type { Island } from "@/lib/world";

// Pips are drawn inside of what they belong to, the sky or an island, so the
// browser moves both together and no script runs while scrolling.

/** Long enough for all events of one frame. */
const ORIGIN_MS = 8;
/** Pips above an island fall down on it, up to this share of its height. */
const ABOVE = 0.55;
const BELOW = 0.6;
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

  /** How far down the grass is at a spot, if this is an island. */
  getFloor(x: number): number | undefined {
    if (!this.island) return undefined;
    const share = Math.max(0, Math.min(1, x / this.width));
    return getGroundLevel(this.island, share) * this.host.clientHeight;
  }

  /** Whether a point on screen is over this island. */
  covers(point: Point): boolean {
    const { x, y } = this.toLocal(point);
    const height = this.host.clientHeight;
    return (
      x > this.width * 0.02 &&
      x < this.width * 0.98 &&
      y > -height * ABOVE &&
      y < height * BELOW
    );
  }

  toLocal({ x, y }: Point): Point {
    return { x: x - this.origin.x, y: y - this.origin.y };
  }

  toScreen({ x, y }: Point): Point {
    return { x: x + this.origin.x, y: y + this.origin.y };
  }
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
