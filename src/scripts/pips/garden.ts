import type { Point } from "@/lib/dot-outline";
import { findLoop } from "@/lib/gestures";

import type { Colony } from ".";
import type { Ground } from "./grounds";
import { sparkle } from "./puffs";
import { rain } from "./rain";

// The two ways to garden with nothing but the pointer: stroking the grass
// grows something there, and drawing a circle in the sky brings rain.

const GRASS = { above: 34, below: 62 };
/** Stroking this far back and forth plants something. */
const STROKE = 380;
const STROKE_TURNS = 2;
const STROKE_PAUSE_MS = 700;
const LOOP_MS = 1500;
const LOOP_STEP = 7;
const PAUSE_MS = 5000;
const RAIN_DELAY_MS = 2600;

export function watchGarden(colony: Colony) {
  let path: (Point & { time: number })[] = [];
  let stroke = {
    ground: undefined as Ground | undefined,
    length: 0,
    turns: 0,
    way: 0,
  };
  let last: (Point & { time: number }) | undefined;
  let readyAt = 0;

  const plant = (ground: Ground, x: number, at: Point) => {
    readyAt = performance.now() + PAUSE_MS;
    sparkle(colony.sky, at, 12);
    if (ground.island)
      void colony.nudge({
        island: ground.island,
        type: "plant",
        x: Math.max(0, Math.min(1, x / ground.width)),
      });
  };

  const water = (loop: Point & { size: number }) => {
    const { ground } = colony.findNearestIsland(loop);
    if (!ground?.island) return;
    readyAt = performance.now() + PAUSE_MS;
    const { island } = ground;
    const x = Math.max(
      ground.width * 0.12,
      Math.min(ground.width * 0.88, ground.toLocal(loop).x)
    );
    const over = ground.toScreen({ x, y: (ground.getFloor(x) ?? 0) - 170 });
    rain(
      colony.sky.element,
      { ...colony.sky.toLocal(loop), size: loop.size },
      colony.sky.toLocal(over)
    );
    setTimeout(() => {
      colony.cheer(ground);
      void colony.nudge({ island, type: "water" });
    }, RAIN_DELAY_MS);
  };

  const strokeGrass = (at: Point, moved: number, way: number) => {
    const ground = colony.islands.find((island) => {
      const { x, y } = island.toLocal(at);
      const floor = island.getFloor(x);
      return (
        floor !== undefined &&
        x > 0 &&
        x < island.width &&
        y > floor - GRASS.above &&
        y < floor + GRASS.below
      );
    });
    if (!ground || ground !== stroke.ground)
      stroke = { ground, length: 0, turns: 0, way };
    if (!ground) return false;
    stroke.length += moved;
    if (way !== 0 && way !== stroke.way) {
      stroke.turns++;
      stroke.way = way;
    }
    if (Math.random() < 0.22) sparkle(colony.sky, at, 1);
    if (stroke.length < STROKE || stroke.turns < STROKE_TURNS) return true;
    stroke = { ground: undefined, length: 0, turns: 0, way: 0 };
    plant(ground, ground.toLocal(at).x, at);
    return true;
  };

  addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType !== "mouse" || event.buttons !== 0) return;
      const now = performance.now();
      const at = { time: now, x: event.clientX, y: event.clientY };
      const before = last;
      last = at;
      if (now < readyAt || colony.isPlaying()) {
        path = [];
        return;
      }
      if (!before || now - before.time > STROKE_PAUSE_MS) {
        stroke.ground = undefined;
        path = [at];
        return;
      }
      const moved = Math.hypot(at.x - before.x, at.y - before.y);
      const way =
        Math.abs(at.x - before.x) < 2 ? 0 : Math.sign(at.x - before.x);
      if (strokeGrass(at, moved, way)) {
        path = [];
        return;
      }

      const end = path.at(-1);
      if (end && Math.hypot(at.x - end.x, at.y - end.y) < LOOP_STEP) return;
      path = [...path.filter(({ time }) => now - time < LOOP_MS), at];
      // The circle may start anywhere on the way.
      for (let start = 0; start < path.length - 10; start += 3) {
        const loop = findLoop(path.slice(start));
        if (!loop) continue;
        path = [];
        water(loop);
        return;
      }
    },
    { passive: true }
  );
}
