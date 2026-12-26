import { describe, expect, test } from "vitest";

import {
  ISLANDS,
  KINDS,
  LIFE_MS,
  type Nudge,
  SLOTS,
  type StoredWorld,
  createRandom,
  createWorld,
  getPublicWorld,
  getScenery,
  hasBoat,
  hasBridge,
  isTooEager,
  nudgeWorld,
  parseNudge,
  tidyWorld,
} from "../../src/lib/world";

const NOW = Date.parse("2026-12-27T12:00:00Z");
const VISITOR = "00000000-0000-4000-8000-000000000000";

function play(nudges: Nudge[], from = createWorld()): StoredWorld {
  const random = createRandom(7);
  return nudges.reduce(
    (world, nudge, index) =>
      nudgeWorld(world, nudge, { now: NOW + index, random, visitor: VISITOR }),
    from
  );
}

function getCrowd(count: number): Nudge[] {
  const random = createRandom(3);
  const types = ["move-in", "plant", "shine"] as const;
  return Array.from({ length: count }, () => ({
    island: ISLANDS[Math.floor(random() * ISLANDS.length)]!,
    type: types[Math.floor(random() * types.length)]!,
    x: random(),
  }));
}

describe("nudgeWorld", () => {
  test("stays balanced however many people play", () => {
    const { pips, things } = play(getCrowd(3000));

    for (const island of ISLANDS) {
      const own = things.filter((thing) => thing.island === island);
      const slots = own.map(({ slot }) => slot);
      expect(new Set(slots).size).toBe(slots.length);
      expect(own.length).toBeLessThanOrEqual(9);
      expect(
        pips.filter((pip) => pip.island === island).length
      ).toBeLessThanOrEqual(7);
      for (const { kind, slot } of own) {
        expect(SLOTS[slot]!.row).toBe(KINDS[kind].row);
        expect(
          own.filter((thing) => thing.kind === kind).length
        ).toBeLessThanOrEqual(KINDS[kind].most);
      }
    }
  });

  test("plants where the visitor stroked the grass", () => {
    const { things } = play([{ island: "reading", type: "plant", x: 0.5 }]);

    expect(things).toHaveLength(1);
    expect(SLOTS[things[0]!.slot]).toEqual({ row: "front", x: 0.49 });
    expect(things[0]!.stage).toBe(1);
  });

  test("builds something when neighbours move in", () => {
    const one = play([{ island: "social", type: "move-in", x: 0.2 }]);
    const two = play([{ island: "social", type: "move-in", x: 0.8 }], one);

    expect(one.things).toHaveLength(0);
    expect(two.things).toHaveLength(1);
    expect(two.pips[0]!.tint).not.toBe(two.pips[1]!.tint);
  });

  test("lets a rainbow grow an island and keep it for longer", () => {
    const world = play([
      { island: "using", type: "plant", x: 0.1 },
      { island: "using", type: "shine" },
    ]);

    expect(world.things[0]).toMatchObject({ stage: 2, tended: NOW + 1 });
  });
});

describe("playing together", () => {
  const visit = (island: "reading" | "listening", visitors: string[]) =>
    visitors.reduce(
      (world, visitor, index) =>
        nudgeWorld(
          world,
          { island, type: "shine" },
          { now: NOW + index, random: createRandom(5), visitor }
        ),
      createWorld()
    );
  const getKinds = (visitors: string[]) =>
    visit("reading", visitors)
      .things.map(({ kind }) => kind)
      .toSorted();

  test("grows special things only for different visitors", () => {
    expect(getKinds(["a", "a", "a", "a", "a"])).toEqual([]);
    expect(getKinds(["a", "b"])).toEqual(["campfire"]);
    expect(getKinds(["a", "b", "c"])).toEqual(["campfire", "picnic"]);
    expect(getKinds(["a", "b", "c", "d"])).toEqual([
      "campfire",
      "hammock",
      "picnic",
    ]);
  });

  test("sends a boat and builds bridges between neighbours", () => {
    const two = getPublicWorld(visit("reading", ["a", "b"])).together;
    const three = getPublicWorld(visit("reading", ["a", "b", "c"])).together;

    expect(hasBoat(two, "reading")).toBe(false);
    expect(hasBoat(three, "reading")).toBe(true);
    expect(hasBridge(two, "listening")).toBe(false);
    expect(hasBridge({ ...two, listening: 2 }, "listening")).toBe(true);
    expect(hasBridge({ ...two, arrival: 9 }, "arrival")).toBe(false);
  });

  test("tells how many helped, but never who", () => {
    const world = getPublicWorld(visit("reading", ["secret-a", "secret-b"]));

    expect(world.together).toEqual({ reading: 2 });
    expect(JSON.stringify(world)).not.toContain("secret");
  });
});

describe("tidyWorld", () => {
  test("lets go of everything nobody cared for in a week", () => {
    const world = play(getCrowd(40));

    expect(tidyWorld(world, NOW + 1000).things.length).toBeGreaterThan(0);
    const { helpers, ...later } = tidyWorld(world, NOW + 100 + LIFE_MS);
    const { helpers: _, ...empty } = createWorld();
    expect(later).toEqual(empty);
    expect(Object.values(helpers).flatMap(Object.keys)).toEqual([]);
  });
});

describe("getScenery", () => {
  test("never leaves an island bare, and always the same", () => {
    const empty = createWorld();

    for (const island of ISLANDS) {
      expect(getScenery(empty, island)).toHaveLength(7);
      expect(getScenery(empty, island)).toEqual(getScenery(empty, island));
    }
  });

  test("leaves everything else in place when something grows", () => {
    const before = getScenery(createWorld(), "arrival");
    const world = play([{ island: "arrival", type: "plant", x: 0.3 }]);
    const after = getScenery(world, "arrival").filter(({ born }) => born === 0);

    for (const thing of after) expect(before).toContainEqual(thing);
    expect(after.length).toBeGreaterThanOrEqual(before.length - 1);
  });
});

describe("isTooEager", () => {
  test("slows down one visitor, but nobody else", () => {
    const world = play(getCrowd(24));

    expect(isTooEager(world, VISITOR, NOW + 100)).toBe(true);
    expect(isTooEager(world, "somebody else", NOW + 100)).toBe(false);
    expect(isTooEager(world, VISITOR, NOW + 3_600_000)).toBe(false);
  });
});

describe("parseNudge", () => {
  test("only accepts what the world knows", () => {
    expect(parseNudge({ island: "social", type: "plant", x: 0.5 })).toEqual({
      island: "social",
      type: "plant",
      x: 0.5,
    });
    expect(parseNudge({ island: "mars", type: "shine" })).toBeUndefined();
    expect(
      parseNudge({ island: "social", type: "plant", x: 7 })
    ).toBeUndefined();
    expect(
      parseNudge({ island: "social", type: "<script>", x: 0.5 })
    ).toBeUndefined();
    expect(parseNudge(null)).toBeUndefined();
  });
});
