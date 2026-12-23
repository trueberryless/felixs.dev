/** The speed in pixels per second at which the dot is stretched the most. */
const FULL_STRETCH_SPEED = 4200;
const MAX_STRETCH = 0.62;
/** Links at least this tall and wide hold a disc, smaller ones get wrapped. */
const DISC_MIN_SIDE = 52;
const LARGE_SIDE = 130;

export type DotIcon = "close" | "external" | "open" | "play" | "zoom";

export type DotKind =
  "caret" | "disc" | "dot" | "inside" | "line" | "ring" | "wrap";

export interface Box {
  height: number;
  width: number;
}

export interface TargetTraits extends Box {
  isButtonPill: boolean;
  isExternal: boolean;
  isGraphic: boolean;
  isInline: boolean;
  isLink: boolean;
  isTextField: boolean;
}

/** What the dot turns into over a target, from its role and size alone. */
export function getDotKind(traits: TargetTraits): {
  icon?: DotIcon;
  kind: DotKind;
} {
  if (traits.isTextField) return { kind: "caret" };
  if (traits.isButtonPill) return { kind: "inside" };
  if (traits.isGraphic) return { kind: "ring" };
  if (traits.isLink && traits.isInline) return { kind: "line" };
  if (Math.min(traits.width, traits.height) < DISC_MIN_SIDE) {
    return { kind: "wrap" };
  }
  if (!traits.isLink) return { kind: "ring" };
  return { icon: traits.isExternal ? "external" : "open", kind: "disc" };
}

export function getDiscSize({ height, width }: Box): number {
  return Math.min(height, width) < LARGE_SIDE ? 30 : 40;
}

/**
 * The stretch from a velocity as a vector at twice its angle. Moving left and
 * right stretch the same way, so turning around never spins the dot, and a
 * spring overshooting past zero squashes it across.
 */
export function getStretchVector(
  velocityX: number,
  velocityY: number
): { x: number; y: number } {
  const speed = Math.hypot(velocityX, velocityY);
  if (speed < 1) return { x: 0, y: 0 };
  const amount = MAX_STRETCH * Math.tanh(speed / FULL_STRETCH_SPEED);
  const angle = 2 * Math.atan2(velocityY, velocityX);
  return { x: amount * Math.cos(angle), y: amount * Math.sin(angle) };
}

/** A stretch vector as rotation and scales that keep the dot's area. */
export function getStretchTransform(
  x: number,
  y: number
): { angle: number; long: number; short: number } {
  const long = 1 + Math.hypot(x, y);
  return { angle: Math.atan2(y, x) / 2, long, short: 1 / long };
}
