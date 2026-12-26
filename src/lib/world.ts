// The rules of the Pips' shared world. Visitors only nudge it, the rules decide
// what grows and where. Everything has a fixed set of good spots, a balanced
// mix and an end, so the world stays pretty however many people play.

const DAY_MS = 86_400_000;
/** Whatever nobody looks after is gone after a week. */
export const LIFE_MS = 7 * DAY_MS;
const PIPS_PER_ISLAND = 7;
/** Every so many new pips, an island gets another building or tree. */
const PIPS_PER_THING = 2;
const MAX_STAGE = 3;
const NUDGES = 24;
const NUDGE_WINDOW_MS = 10 * 60_000;
const RAINBOW_MS = 45_000;
/** With this many visitors, a boat sails around an island. */
const BOAT_HELPERS = 3;
/** Neighbouring islands with this many visitors each get a bridge. */
const BRIDGE_HELPERS = 2;

// In the order of the site's navigation, so neighbours are neighbours there.
export const ISLANDS = [
  "arrival",
  "writing",
  "reading",
  "listening",
  "meeting",
  "building",
  "using",
  "working",
] as const;
export type Island = (typeof ISLANDS)[number];

type Row = "back" | "front";

export interface Slot {
  row: Row;
  /** From the left edge of the island to the right, 0 to 1. */
  x: number;
}

/** The spots of an island. Neighbouring rows stand in each other's gaps. */
export const SLOTS: readonly Slot[] = [
  ...[0.045, 0.145, 0.245, 0.345].map((x) => ({
    row: "back" as const,
    x,
  })),
  ...[0.04, 0.17, 0.31, 0.46, 0.6, 0.76, 0.93].map((x) => ({
    row: "front" as const,
    x,
  })),
];

/** How many spots of a row may be taken, so there is always some air. */
const ROOM: Record<Row, number> = { back: 3, front: 5 };
/** How many stand there anyway, so an island is never bare. */
const NATURAL: Record<Row, number> = { back: 2, front: 4 };

interface KindRule {
  /**
   * How many different visitors have to look after an island before this one
   * grows there. The others grow by themselves.
   */
  helpers?: number;
  /** How many an island may have. */
  most: number;
  row: Row;
  /** How many there should be, compared to the others in its row. */
  share: number;
}

export const KINDS = {
  bench: { most: 1, row: "front", share: 1 },
  blossom: { most: 2, row: "back", share: 2 },
  bush: { most: 2, row: "front", share: 1.5 },
  campfire: { helpers: 2, most: 1, row: "front", share: 0 },
  flowers: { most: 3, row: "front", share: 3 },
  hammock: { helpers: 4, most: 1, row: "back", share: 0 },
  house: { most: 2, row: "back", share: 2.5 },
  lantern: { most: 2, row: "front", share: 1 },
  mushroom: { most: 2, row: "front", share: 1.5 },
  picnic: { helpers: 3, most: 1, row: "front", share: 0 },
  pond: { most: 1, row: "front", share: 1 },
  tree: { most: 2, row: "back", share: 2 },
  windmill: { most: 1, row: "back", share: 1 },
} satisfies Record<string, KindRule>;
export type Kind = keyof typeof KINDS;

export interface Thing {
  born: number;
  island: Island;
  kind: Kind;
  slot: number;
  /** 1 is a sprout, 3 is grown up. */
  stage: number;
  /** When it was last looked after. */
  tended: number;
}

interface Pip {
  born: number;
  id: string;
  island: Island;
  tended: number;
  /** One of the rainbow's colours. */
  tint: number;
  x: number;
}

interface Rainbow {
  island: Island;
  time: number;
}

/** How many different visitors have looked after each island lately. */
export type Together = Partial<Record<Island, number>>;

export interface World {
  pips: Pip[];
  /** The ones that were drawn a moment ago, for everyone who is watching. */
  rainbows: Rainbow[];
  things: Thing[];
  together: Together;
}

export interface StoredWorld extends Omit<World, "together"> {
  /** When each visitor last looked after an island. */
  helpers: Partial<Record<Island, Record<string, number>>>;
  /** When each visitor last nudged the world, to slow down floods. */
  nudges: Record<string, number[]>;
}

export type Nudge =
  | { island: Island; type: "move-in"; x: number }
  | { island: Island; type: "plant"; x: number }
  | { island: Island; type: "shine" };

const TINTS = 7;

export function createWorld(): StoredWorld {
  return { helpers: {}, nudges: {}, pips: [], rainbows: [], things: [] };
}

/** Reads a nudge from a request, or nothing if it makes no sense. */
export function parseNudge(value: unknown): Nudge | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { island, type, x } = value as Record<string, unknown>;
  if (!ISLANDS.includes(island as Island)) return undefined;
  const at = { island: island as Island };
  if (type === "shine") return { ...at, type };
  if (type !== "move-in" && type !== "plant") return undefined;
  if (typeof x !== "number" || !(x >= 0 && x <= 1)) return undefined;
  return { ...at, type, x };
}

/** Whether a visitor has nudged the world too often in a short time. */
export function isTooEager(
  { nudges }: StoredWorld,
  visitor: string,
  now: number
): boolean {
  const recent = (nudges[visitor] ?? []).filter(
    (time) => now - time < NUDGE_WINDOW_MS
  );
  return recent.length >= NUDGES;
}

/** The world after a nudge, tidied up. */
export function nudgeWorld(
  before: StoredWorld,
  nudge: Nudge,
  {
    now,
    random,
    visitor,
  }: { now: number; random: () => number; visitor: string }
): StoredWorld {
  const world = tidyWorld(before, now);
  world.nudges[visitor] = [...(world.nudges[visitor] ?? []), now];
  const { island } = nudge;
  world.helpers[island] = { ...world.helpers[island], [visitor]: now };
  growTogether(world, island, now);
  if (nudge.type === "shine") shine(world, nudge.island, now);
  else if (nudge.type === "plant")
    grow(world, nudge.island, "front", nudge.x, now, random);
  else moveIn(world, nudge, now, random);
  return world;
}

/** Lets go of what nobody has looked after for a week. */
export function tidyWorld(world: StoredWorld, now: number): StoredWorld {
  const isAlive = ({ tended }: { tended: number }) => now - tended < LIFE_MS;
  return {
    helpers: Object.fromEntries(
      Object.entries(world.helpers).map(([island, visitors]) => [
        island,
        Object.fromEntries(
          Object.entries(visitors).filter(([, time]) => now - time < LIFE_MS)
        ),
      ])
    ),
    nudges: Object.fromEntries(
      Object.entries(world.nudges)
        .map(
          ([visitor, times]) =>
            [
              visitor,
              times.filter((time) => now - time < NUDGE_WINDOW_MS),
            ] as const
        )
        .filter(([, times]) => times.length > 0)
    ),
    pips: world.pips.filter(isAlive),
    rainbows: world.rainbows.filter(({ time }) => now - time < RAINBOW_MS),
    things: world.things.filter(isAlive),
  };
}

/**
 * Everything that stands on an island. A few things are always there, and only
 * step aside where visitors grow something, so nothing else ever moves.
 */
export function getScenery(
  { things }: Pick<World, "things">,
  island: Island
): Thing[] {
  const own = things.filter((thing) => thing.island === island);
  for (const natural of getNaturalThings(island)) {
    const { row } = KINDS[natural.kind];
    const alike = own.filter(({ kind }) => kind === natural.kind).length;
    const isWelcome =
      own.filter((thing) => isIn(thing, row)).length < NATURAL[row] &&
      own.every(({ slot }) => slot !== natural.slot) &&
      alike < KINDS[natural.kind].most;
    if (isWelcome) own.push(natural);
  }
  return own.toSorted((a, b) => a.slot - b.slot);
}

function getNaturalThings(island: Island): Thing[] {
  const random = createRandom(ISLANDS.indexOf(island) + 1);
  const natural: Thing[] = [];
  for (const row of ["back", "front"] as const) {
    for (let count = 0; count < NATURAL[row]; count++) {
      const slots = getFreeSlots(natural, row);
      const slot = slots[Math.floor(random() * slots.length)];
      const kind =
        slot === undefined ? undefined : pickKind(natural, row, slot, random);
      if (slot === undefined || !kind) break;
      natural.push({
        born: 0,
        island,
        kind,
        slot,
        stage: MAX_STAGE,
        tended: 0,
      });
    }
  }
  return natural;
}

/** What visitors may know, which leaves out who did what. */
export function getPublicWorld(world: StoredWorld): World {
  const { pips, rainbows, things } = world;
  const together: Together = {};
  for (const island of ISLANDS) {
    const count = countHelpers(world, island);
    if (count > 0) together[island] = count;
  }
  return { pips, rainbows, things, together };
}

export function hasBoat(together: Together, island: Island): boolean {
  return (together[island] ?? 0) >= BOAT_HELPERS;
}

/** Whether steps lead down to an island from the one above. */
export function hasBridge(together: Together, island: Island): boolean {
  const above = ISLANDS[ISLANDS.indexOf(island) - 1];
  return (
    above !== undefined &&
    [above, island].every((end) => (together[end] ?? 0) >= BRIDGE_HELPERS)
  );
}

function countHelpers({ helpers }: StoredWorld, island: Island) {
  return Object.keys(helpers[island] ?? {}).length;
}

/** Grows what only comes from playing together, one thing per nudge. */
function growTogether(world: StoredWorld, island: Island, now: number) {
  const count = countHelpers(world, island);
  const own = world.things.filter((thing) => thing.island === island);
  const kind = (Object.keys(KINDS) as Kind[])
    .filter((candidate) => {
      const { helpers }: KindRule = KINDS[candidate];
      return (
        helpers !== undefined &&
        helpers <= count &&
        own.every((thing) => thing.kind !== candidate)
      );
    })
    .toSorted((a, b) => getHelpers(a) - getHelpers(b))[0];
  if (!kind) return;

  const { row } = KINDS[kind];
  const inRow = own.filter((thing) => isIn(thing, row));
  const middle = (slot: number) => Math.abs((SLOTS[slot]?.x ?? 0) - 0.5);
  let slot = getFreeSlots(own, row).toSorted(
    (a, b) => middle(a) - middle(b)
  )[0];
  if (inRow.length >= ROOM[row] || slot === undefined) {
    // It takes the place of what was forgotten the longest.
    const oldest = inRow
      .filter((thing) => getHelpers(thing.kind) === 0)
      .toSorted((a, b) => a.tended - b.tended)[0];
    if (!oldest) return;
    ({ slot } = oldest);
    world.things = world.things.filter((thing) => thing !== oldest);
  }
  world.things.push({ born: now, island, kind, slot, stage: 2, tended: now });
}

function getHelpers(kind: Kind): number {
  const { helpers }: KindRule = KINDS[kind];
  return helpers ?? 0;
}

function moveIn(
  world: StoredWorld,
  { island, x }: { island: Island; x: number },
  now: number,
  random: () => number
) {
  const neighbours = world.pips.filter((pip) => pip.island === island);
  // A full island says goodbye to whoever has lived there the longest.
  if (neighbours.length >= PIPS_PER_ISLAND) {
    const oldest = neighbours.toSorted((a, b) => a.tended - b.tended)[0];
    world.pips = world.pips.filter((pip) => pip !== oldest);
  }
  world.pips.push({
    born: now,
    id: `${now.toString(36)}${Math.floor(random() * 1e6).toString(36)}`,
    island,
    tended: now,
    tint: pickTint(neighbours, random),
    x,
  });
  if ((neighbours.length + 1) % PIPS_PER_THING === 0)
    grow(world, island, "back", x, now, random);
}

/** Grows something new nearby, or helps what is there when all is taken. */
function grow(
  world: StoredWorld,
  island: Island,
  row: Row,
  x: number,
  now: number,
  random: () => number
) {
  const own = world.things.filter((thing) => thing.island === island);
  const inRow = own.filter((thing) => isIn(thing, row));
  const near = (slot: number) => Math.abs((SLOTS[slot]?.x ?? 0) - x);
  const slot = getFreeSlots(own, row).toSorted((a, b) => near(a) - near(b))[0];
  const kind =
    slot === undefined || inRow.length >= ROOM[row]
      ? undefined
      : pickKind(own, row, slot, random);
  if (slot !== undefined && kind) {
    world.things.push({ born: now, island, kind, slot, stage: 1, tended: now });
    return;
  }
  const nearest = inRow.toSorted((a, b) => near(a.slot) - near(b.slot))[0];
  if (nearest) tend(nearest, now);
}

/** A rainbow makes everything on an island grow and stay longer. */
function shine(world: StoredWorld, island: Island, now: number) {
  world.rainbows.push({ island, time: now });
  for (const thing of world.things)
    if (thing.island === island) tend(thing, now);
  for (const pip of world.pips) if (pip.island === island) pip.tended = now;
}

function tend(thing: Thing, now: number) {
  thing.stage = Math.min(MAX_STAGE, thing.stage + 1);
  thing.tended = now;
}

/** The kind an island misses most, and never the same one side by side. */
function pickKind(
  own: Thing[],
  row: Row,
  slot: number,
  random: () => number
): Kind | undefined {
  const beside = new Set(
    own
      .filter((thing) => isIn(thing, row) && Math.abs(thing.slot - slot) === 1)
      .map(({ kind }) => kind)
  );
  const wishes = (Object.keys(KINDS) as Kind[])
    .filter((kind) => KINDS[kind].row === row && !beside.has(kind))
    .map((kind) => {
      const count = own.filter((thing) => thing.kind === kind).length;
      const { most, share } = KINDS[kind];
      return { kind, wish: count >= most ? 0 : share / (1 + count * 2) };
    })
    .filter(({ wish }) => wish > 0);
  let left = random() * wishes.reduce((sum, { wish }) => sum + wish, 0);
  for (const { kind, wish } of wishes) {
    left -= wish;
    if (left <= 0) return kind;
  }
  return wishes.at(-1)?.kind;
}

function pickTint(neighbours: Pip[], random: () => number) {
  const counts = Array.from(
    { length: TINTS },
    (_, tint) => neighbours.filter((pip) => pip.tint === tint).length
  );
  const fewest = Math.min(...counts);
  const rare = counts.flatMap((count, tint) =>
    count === fewest ? [tint] : []
  );
  return rare[Math.floor(random() * rare.length)] ?? 0;
}

function getFreeSlots(own: Thing[], row: Row): number[] {
  const taken = new Set(own.map(({ slot }) => slot));
  return SLOTS.flatMap((slot, index) =>
    slot.row === row && !taken.has(index) ? [index] : []
  );
}

function isIn({ kind }: Thing, row: Row) {
  return KINDS[kind].row === row;
}

/** Always the same numbers for a seed, so an island always looks the same. */
export function createRandom(seed: number): () => number {
  let state = seed * 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}
