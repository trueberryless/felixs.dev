import type { Point } from "@/lib/dot-outline";

// Friends belong to what they stand on: the page, the name in the hero, or a
// section on the landing page's pinned stage. They are drawn inside of it, so
// the browser moves both together and no script runs while scrolling.

const PAGE = "page";
const HERO = "hero";
const STORY = "story-";
const STAGE = ".stories-stage";
const STORY_FRAME = ":scope > .story-frame";
/** Long enough for all events of one frame. */
const ORIGIN_MS = 8;

const SVG = "http://www.w3.org/2000/svg";

export class Ground {
  readonly element = document.createElement("div");
  readonly goo = document.createElementNS(SVG, "path");
  readonly host: HTMLElement;
  readonly key: string;
  #measured = Number.NEGATIVE_INFINITY;
  #origin: Point = { x: 0, y: 0 };

  constructor(key: string, host: HTMLElement) {
    this.host = host;
    this.key = key;
    this.element.className = "friends-ground";
    this.element.setAttribute("aria-hidden", "true");
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("class", "friend-goo");
    svg.setAttribute("width", "1");
    svg.setAttribute("height", "1");
    svg.append(this.goo);
    this.element.append(svg);
    host.append(this.element);
    this.update();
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

  /** Whether its section is on stage. Other grounds always are. */
  get isActive() {
    return this.element.dataset.offstage === undefined;
  }

  /** Follows its section on and off the stage. */
  update() {
    if (!this.key.startsWith(STORY)) return;
    const frame = getFrames()[Number(this.key.slice(STORY.length))];
    if (frame?.dataset.active === "true") delete this.element.dataset.offstage;
    else this.element.dataset.offstage = frame?.dataset.side ?? "after";
  }

  toLocal({ x, y }: Point): Point {
    return { x: x - this.origin.x, y: y - this.origin.y };
  }

  toScreen({ x, y }: Point): Point {
    return { x: x + this.origin.x, y: y + this.origin.y };
  }
}

/** Which ground is at a point on screen. */
export function getGroundKey({ x, y }: Point): string {
  const hit = document.elementFromPoint(x, y);
  if (hit?.closest("#hero-section")) return HERO;
  if (!hit?.closest("[data-stories]") || !isStaged()) return PAGE;
  const active = getFrames().findIndex(
    ({ dataset }) => dataset.active === "true"
  );
  return `${STORY}${Math.max(0, active)}`;
}

/** The element a ground lies on, if this page has it at this size. */
export function findHost(key: string): HTMLElement | null {
  if (key === PAGE) return document.documentElement;
  if (key === HERO)
    return document.querySelector<HTMLElement>(".hero-center-wrapper");
  return isStaged() ? document.querySelector<HTMLElement>(STAGE) : null;
}

/** Calls back whenever another section is on stage. */
export function watchStage(callback: () => void): () => void {
  const stage = document.querySelector(STAGE);
  if (!stage) return () => undefined;
  const observer = new MutationObserver(callback);
  observer.observe(stage, {
    attributeFilter: ["data-active", "data-side"],
    subtree: true,
  });
  return () => observer.disconnect();
}

// Narrow screens list the sections one below the other instead.
function isStaged() {
  const stage = document.querySelector(STAGE);
  return stage !== null && getComputedStyle(stage).position === "sticky";
}

function getFrames() {
  return [
    ...(document
      .querySelector(STAGE)
      ?.querySelectorAll<HTMLElement>(STORY_FRAME) ?? []),
  ];
}
