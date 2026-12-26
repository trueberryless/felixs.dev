import { describe, expect, test } from "vitest";

import {
  formatDuration,
  formatList,
  formatMonth,
  formatPeriod,
  formatRole,
  formatRoleInSentence,
  getActiveItems,
  getHost,
  getItemsPerYear,
  getKindCounts,
  getLongestUsed,
  getMonthsUsed,
  getRolesByItem,
  getStartedItems,
  getStartedThisYear,
  parseUseItem,
  resolveUses,
  splitTextLink,
} from "../../src/lib/uses";

const DID = "did:plc:pbjvqaziagcyv2vqodldn5op";
const NOW = Date.parse("2026-12-20T12:00:00Z");

function record(rkey: string, value: Record<string, unknown>) {
  return {
    uri: `at://${DID}/is.using.item/${rkey}`,
    value: { $type: "is.using.item", ...value },
  };
}

function item(rkey: string, value: Record<string, unknown>) {
  const parsed = parseUseItem(
    record(rkey, { status: "is.using.defs#statusUsing", ...value })
  );
  if (!parsed) throw new Error(`Could not parse \`${rkey}\`.`);
  return parsed;
}

const zed = item("zed", {
  area: "is.using.defs#areaTech",
  category: "Code editor",
  kind: "is.using.defs#kindSoftware",
  name: "Zed",
  startedAt: "2025-10",
});
const spotify = item("spotify", {
  area: "is.using.defs#areaMusic",
  kind: "is.using.defs#kindService",
  name: "Spotify",
  startedAt: "2018-02",
});
const mac = item("mac", {
  area: "tech",
  brand: "Apple",
  kind: "hardware",
  model: "MacBook Air 13-inch (M4)",
  name: 'MacBook Air 13" M4',
  startedAt: "2025-09",
});

describe("parseUseItem", () => {
  test("reads full and short tokens", () => {
    expect(zed).toMatchObject({
      area: "tech",
      kind: "software",
      rkey: "zed",
      status: "using",
    });
    expect(mac).toMatchObject({ area: "tech", kind: "hardware" });
    expect(
      item("x", { name: "X", status: "is.using.defs#statusDropped" }).status
    ).toBe("dropped");
  });

  test("joins brand and model when they differ from the name", () => {
    expect(mac.model).toBe("Apple MacBook Air 13-inch (M4)");
    expect(
      item("p", { brand: "Google", model: "Pixel 8a", name: "Google Pixel 8a" })
        .model
    ).toBeUndefined();
  });

  test("takes the first image as the icon and keeps only web links", () => {
    const parsed = item("icon", {
      images: [{ alt: "A logo", image: { ref: { $link: "bafkrei123" } } }],
      name: "Icon",
      url: "javascript:alert(1)",
    });

    expect(parsed.icon).toEqual({ alt: "A logo", cid: "bafkrei123" });
    expect(parsed.url).toBeUndefined();
    expect(
      item("empty-url", { name: "Empty", url: "https://" }).url
    ).toBeUndefined();
  });

  test("keeps parts of a bundle except the item itself", () => {
    const nix = item("nix", {
      includes: [
        { name: "Nix" },
        { name: "nix-darwin", url: "https://github.com/nix-darwin/nix-darwin" },
      ],
      name: "Nix",
    });

    expect(nix.includes).toEqual([
      { name: "nix-darwin", url: "https://github.com/nix-darwin/nix-darwin" },
    ]);
  });

  test("skips records without a name and ignores malformed dates", () => {
    expect(parseUseItem(record("empty", { name: " " }))).toBeUndefined();
    expect(parseUseItem({ value: {} })).toBeUndefined();
    expect(
      item("d", { name: "D", startedAt: "2025-09-01" }).startedAt
    ).toBeUndefined();
    expect(
      item("m", { name: "M", startedAt: "2025-13" }).startedAt
    ).toBeUndefined();
  });
});

describe("resolveUses", () => {
  test("pairs favourites and defaults with their items, in profile order", () => {
    const uses = resolveUses([zed, spotify, mac], {
      defaults: [
        { items: [zed.uri], role: "code-editor" },
        { items: ["at://missing"], role: "terminal" },
      ],
      featured: [spotify.uri, "at://missing", zed.uri],
    });

    expect(uses.featured.map(({ name }) => name)).toEqual(["Spotify", "Zed"]);
    expect(uses.defaults).toEqual([
      { items: [zed], label: "Code editor", role: "code-editor" },
    ]);
    expect(uses.items.map(({ name }) => name)).toEqual([
      'MacBook Air 13" M4',
      "Zed",
      "Spotify",
    ]);
  });

  test("works without a profile", () => {
    expect(resolveUses([zed], null)).toEqual({
      defaults: [],
      featured: [],
      items: [zed],
    });
  });
});

describe("stats", () => {
  test("formats roles, months and durations", () => {
    expect(formatRole("ai-coding-agent")).toBe("AI coding agent");
    expect(formatMonth("2025-10")).toBe("Oct 2025");
    expect(formatMonth("2024")).toBe("2024");
    expect(getHost("https://www.spotify.com/")).toBe("spotify.com");
    expect(formatDuration(0)).toBe("new this month");
    expect(formatDuration(5)).toBe("5 months");
    expect(formatDuration(15)).toBe("1 year and 3 months");
    expect(formatDuration(106)).toBe("8 years");
  });

  test("counts months until now, or until an item was dropped", () => {
    expect(getMonthsUsed(spotify, NOW)).toBe(106);
    expect(
      getMonthsUsed(
        item("old", {
          endedAt: "2024",
          name: "Old",
          startedAt: "2019",
          status: "dropped",
        }),
        NOW
      )
    ).toBe(60);
    expect(getMonthsUsed(item("n", { name: "N" }), NOW)).toBeNaN();
  });

  test("counts only items in use", () => {
    const dropped = item("dropped", {
      name: "Dropped",
      status: "is.using.defs#statusDropped",
    });
    const hidden = item("hidden", { excludeFromCounts: true, name: "Hidden" });

    expect(getActiveItems([zed, dropped, hidden])).toEqual([zed]);
  });

  test("keeps dropped items among the started ones, without planned and hidden ones", () => {
    const dropped = item("dropped", {
      name: "Dropped",
      status: "is.using.defs#statusDropped",
    });
    const planned = item("planned", {
      name: "Planned",
      status: "is.using.defs#statusPlanned",
    });
    const hidden = item("hidden", { excludeFromCounts: true, name: "Hidden" });

    expect(getStartedItems([zed, dropped, planned, hidden])).toEqual([
      zed,
      dropped,
    ]);
  });

  test("formats the period an item was in use", () => {
    const dropped = { name: "Arc", startedAt: "2023-12", status: "dropped" };

    expect(formatPeriod(zed)).toBe("since Oct 2025");
    expect(formatPeriod(item("arc", { ...dropped, endedAt: "2024-10" }))).toBe(
      "Dec 2023 to Oct 2024"
    );
    expect(formatPeriod(item("arc", dropped))).toBe(
      "from Dec 2023, no longer in use"
    );
    expect(formatPeriod(item("n", { name: "N" }))).toBeUndefined();
  });

  test("groups by kind and year", () => {
    expect(getKindCounts([zed, spotify, mac])).toEqual([
      { count: 1, kind: "hardware" },
      { count: 1, kind: "software" },
      { count: 1, kind: "service" },
    ]);

    const years = getItemsPerYear([zed, spotify, mac], NOW);
    expect(years.map(({ year }) => year)).toEqual([
      2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026,
    ]);
    expect(years.at(-2)?.items.map(({ name }) => name)).toEqual([
      'MacBook Air 13" M4',
      "Zed",
    ]);
  });

  test("ranks items by how long they have been in use", () => {
    expect(
      getLongestUsed([zed, spotify, mac], NOW).map(({ months }) => months)
    ).toEqual([106, 15, 14]);
  });

  test("finds items started this year and the jobs each one does", () => {
    const rex = item("rex", { name: "Rex", startedAt: "2026-12" });

    expect(getStartedThisYear([zed, rex], NOW)).toEqual([rex]);
    expect(
      getRolesByItem([
        { items: [zed], label: "Code editor", role: "code-editor" },
        { items: [zed, rex], label: "Terminal", role: "terminal" },
      ])
    ).toEqual(
      new Map([
        [zed.uri, ["Code editor", "Terminal"]],
        [rex.uri, ["Terminal"]],
      ])
    );
    expect(formatList(["Zed", "Rex", "Zen"])).toBe("Zed, Rex and Zen");
  });

  test("lowercases roles inside a sentence, except acronyms", () => {
    expect(formatRoleInSentence("Code editor")).toBe("code editor");
    expect(formatRoleInSentence("AI coding agent")).toBe("AI coding agent");
  });

  test("splits a trailing link off a text and keeps its brackets", () => {
    expect(
      splitTextLink("a theme btw (https://github.com/trueberryless/nix)")
    ).toEqual({
      after: ")",
      before: "a theme btw",
      link: { host: "github.com", url: "https://github.com/trueberryless/nix" },
    });
    expect(splitTextLink("closed source")).toEqual({
      after: "",
      before: "closed source",
      link: undefined,
    });
  });
});
