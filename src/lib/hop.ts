export interface Landing {
  /** Distance from the left in pixels. */
  x: number;
  /** Distance from the top in pixels, where the ball touches down. */
  y: number;
}

export interface Hops {
  /** When the ball lands on each spot, in milliseconds. */
  landings: number[];
  total: number;
  x: Keyframe[];
  y: Keyframe[];
}

export interface HopOptions {
  /** How far above the first spot the ball falls from. */
  drop: number;
  dropMs: number;
  /** The first hop's time, later ones shorten towards `quickestMs`. */
  hopMs: number;
  /** How high a hop of `hopMs` rises. */
  lift: number;
  quickestMs: number;
}

// Rising slows down and falling speeds up evenly, which makes a parabola.
const RISE = "cubic-bezier(0.333, 0.667, 0.667, 1)";
const FALL = "cubic-bezier(0.333, 0, 0.667, 0.333)";

/**
 * The keyframes of a ball hopping from spot to spot. Sideways it moves evenly,
 * up and down it follows gravity, so both run on the compositor.
 */
export function getHops(spots: Landing[], options: HopOptions): Hops {
  const { drop, dropMs, hopMs, lift, quickestMs } = options;
  const [first] = spots;
  if (!first) return { landings: [], total: 0, x: [], y: [] };

  const xs = [
    { at: 0, value: first.x },
    { at: dropMs, value: first.x },
  ];
  const ys = [
    { at: 0, easing: FALL, value: first.y - drop },
    { at: dropMs, easing: RISE, value: first.y },
  ];
  const landings = [dropMs];
  let now = dropMs;

  for (const [index, spot] of spots.entries()) {
    if (index === 0) continue;
    const previous = spots[index - 1]!;
    const progress = spots.length > 2 ? (index - 1) / (spots.length - 2) : 0;
    const duration = hopMs + (quickestMs - hopMs) * progress;
    const top = Math.min(previous.y, spot.y) - lift * (duration / hopMs) ** 2;
    ys.push({ at: now + duration / 2, easing: FALL, value: top });
    now += duration;
    xs.push({ at: now, value: spot.x });
    ys.push({ at: now, easing: RISE, value: spot.y });
    landings.push(now);
  }

  return {
    landings,
    total: now,
    x: xs.map(({ at, value }) => ({
      offset: at / now,
      transform: `translateX(${value.toFixed(2)}px)`,
    })),
    y: ys.map(({ at, easing, value }) => ({
      easing,
      offset: at / now,
      transform: `translateY(${value.toFixed(2)}px)`,
    })),
  };
}
