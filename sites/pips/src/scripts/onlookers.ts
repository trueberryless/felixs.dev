import type { Point } from "@/lib/dot-outline";
import { type Glance, getGlance, stepGlance } from "@/lib/glance";

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
/** How far eyes wander, in the units of a pip that is 44 wide. */
const EYES = 5;
const LEAN_DEGREES = 9;

interface Onlooker extends Point {
  body: SVGElement;
  eyes: SVGElement;
  glance: Glance;
  /** Everyone takes a different time to notice, in milliseconds. */
  lag: number;
}

/** Lets the pips of a chart look at the pointer and lean towards it. */
class PipOnlookers extends HTMLElement {
  #cleanup = new AbortController();
  #frame = 0;
  #isVisible = false;
  #last = 0;
  #onlookers: Onlooker[] = [];
  #pointer: Point | undefined;
  #svg: SVGSVGElement | null = null;

  connectedCallback() {
    this.#cleanup = new AbortController();
    const { signal } = this.#cleanup;
    this.#svg = this.querySelector("svg");
    this.#onlookers = [
      ...this.querySelectorAll<SVGElement>("[data-onlooker]"),
    ].map((body, index) => ({
      body,
      eyes: body.querySelector<SVGElement>("[data-eyes]")!,
      glance: { x: 0, y: 0 },
      lag: 80 + ((index * 61) % 110),
      x: Number(body.dataset.x),
      y: Number(body.dataset.y),
    }));

    const observer = new IntersectionObserver(([entry]) => {
      this.#isVisible = entry?.isIntersecting ?? false;
      this.#wake();
    });
    observer.observe(this.#svg ?? this);
    signal.addEventListener("abort", () => observer.disconnect());

    const options = { passive: true, signal };
    window.addEventListener("pointermove", this.#onMove, options);
    window.addEventListener("scroll", this.#wake, options);
    document.documentElement.addEventListener(
      "pointerleave",
      this.#onLeave,
      options
    );
  }

  disconnectedCallback() {
    this.#cleanup.abort();
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
  }

  #onMove = ({ clientX: x, clientY: y, pointerType }: PointerEvent) => {
    if (pointerType === "touch") return;
    this.#pointer = { x, y };
    this.#wake();
  };

  #onLeave = () => {
    this.#pointer = undefined;
    this.#wake();
  };

  #wake = () => {
    if (this.#frame || !this.#isVisible || reducedMotion.matches) return;
    this.#last = performance.now();
    this.#frame = requestAnimationFrame(this.#draw);
  };

  #draw = (now: number) => {
    this.#frame = 0;
    const elapsed = Math.max(0, Math.min(now - this.#last, 50));
    this.#last = now;

    const matrix = this.#svg?.getScreenCTM();
    if (!matrix) return;
    const pointer =
      this.#pointer &&
      new DOMPoint(this.#pointer.x, this.#pointer.y).matrixTransform(
        matrix.inverse()
      );

    let isMoving = false;
    for (const onlooker of this.#onlookers) {
      const target = pointer ? getGlance(onlooker, pointer) : { x: 0, y: 0 };
      const glance = stepGlance(
        onlooker.glance,
        target,
        elapsed / onlooker.lag
      );
      if (glance === onlooker.glance) continue;
      isMoving = true;
      onlooker.glance = glance;
      onlooker.eyes.style.translate = `${(glance.x * EYES).toFixed(2)}px ${(glance.y * EYES).toFixed(2)}px`;
      onlooker.body.style.rotate = `${(glance.x * LEAN_DEGREES).toFixed(2)}deg`;
    }
    if (isMoving && this.#isVisible) {
      this.#frame = requestAnimationFrame(this.#draw);
    }
  };
}

if (!customElements.get("pip-onlookers")) {
  customElements.define("pip-onlookers", PipOnlookers);
}
