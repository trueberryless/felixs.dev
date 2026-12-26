import { ISLANDS, type Island } from "./world";

// Who is around right now. Every open tab leaves the last bit of its pointer's
// way at the place it visits, and the others there replay it.

/** After this long without a sign, a visitor has left. */
export const VISIT_MS = 24_000;
/** The most samples of a way, which is a few seconds. */
export const MAX_SAMPLES = 40;
const MAX_DELAY_MS = 12_000;
const VISITOR_ID_RE = /^[0-9a-f-]{36}$/;

/** When it was, in milliseconds since the first one, and where on screen. */
export interface Sample {
  isTap: boolean;
  time: number;
  /** From the left to the right edge, 0 to 1. */
  x: number;
  /** From the top to the bottom, 0 to 1. */
  y: number;
}

export interface Visit {
  time: number;
  way: Sample[];
}

export interface Guest extends Visit {
  /** Stays the same during a visit, but does not tell the visitor's id. */
  name: string;
  tint: number;
}

export function isVisitorId(id: unknown): id is string {
  return typeof id === "string" && VISITOR_ID_RE.test(id);
}

export function parsePlace(value: unknown): Island | undefined {
  return ISLANDS.find((island) => island === value);
}

/** Reads a way from a request, or nothing if it makes no sense. */
export function parseWay(value: unknown): Sample[] | undefined {
  if (!Array.isArray(value) || value.length > MAX_SAMPLES) return undefined;
  const way: Sample[] = [];
  for (const sample of value as unknown[]) {
    if (typeof sample !== "object" || sample === null) return undefined;
    const { isTap, time, x, y } = sample as Record<string, unknown>;
    if (!isWithin(time, MAX_DELAY_MS) || !isWithin(x, 1) || !isWithin(y, 1))
      return undefined;
    way.push({ isTap: isTap === true, time, x, y });
  }
  return way;
}

export function isAround({ time }: Visit, now: number): boolean {
  return now - time < VISIT_MS;
}

function isWithin(value: unknown, most: number): value is number {
  return typeof value === "number" && value >= 0 && value <= most;
}
