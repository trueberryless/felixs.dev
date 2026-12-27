import { describe, expect, test, vi } from "vitest";

import pickAtEdge, { config } from "../edge/pick-site.ts";
import { drawSite, isPage, pickSite } from "../pick.ts";
import {
  DEFAULT_SITE,
  SITE_NAMES,
  SITES,
  getBase,
  getNextSite,
} from "../sites.ts";

const ARRIVING = {
  "sec-fetch-mode": "navigate",
  "sec-fetch-site": "none",
  "user-agent": "Mozilla/5.0 Firefox/150.0",
};

const visit = (path: string, headers: Record<string, string> = ARRIVING) =>
  new Request(`https://felixs.dev${path}`, { headers });

const drawPips = () => "pips" as const;

describe("drawSite", () => {
  test("gives every site its share", () => {
    const counts = Object.fromEntries(SITE_NAMES.map((site) => [site, 0]));
    for (let index = 0; index < 1000; index++) {
      const site = drawSite(index / 1000);
      counts[site] = (counts[site] ?? 0) + 1;
    }
    const total = Object.values(SITES).reduce(
      (sum, { share }) => sum + share,
      0
    );

    for (const site of SITE_NAMES) {
      expect(counts[site]).toBeCloseTo((SITES[site].share / total) * 1000, -1);
    }
  });

  test("falls back to the default site", () => {
    expect(drawSite(1)).toBe(DEFAULT_SITE);
  });
});

describe("isPage", () => {
  test.each(["/", "/blog", "/blog/3mpvwzmluok2z", "/nowhere"])(
    "picks a site for %s",
    (path) => expect(isPage(path)).toBe(true)
  );

  test.each([
    "/_astro/index.js",
    "/_pips/blog",
    "/_server-islands/Music",
    "/.netlify/images",
    "/api/world",
    "/favicon.svg",
    "/sitemap-index.xml",
  ])("leaves %s alone", (path) => expect(isPage(path)).toBe(false));
});

describe("pickSite", () => {
  test("draws once somebody arrives, and remembers it", () => {
    expect(pickSite(visit("/"), undefined, drawPips)).toEqual({
      remember: true,
      site: "pips",
    });
  });

  test("keeps the site for the whole visit", () => {
    expect(pickSite(visit("/blog"), "cosmos", drawPips)).toEqual({
      remember: false,
      site: "cosmos",
    });
  });

  test("draws again when the site is gone", () => {
    expect(pickSite(visit("/"), "retired", drawPips).site).toBe("pips");
  });

  test.each([
    ["bots", { ...ARRIVING, "user-agent": "Googlebot/2.1" }],
    ["link previews", { "user-agent": "Slack" }],
    ["open pages", { ...ARRIVING, "sec-fetch-site": "same-origin" }],
    ["prefetches", { "sec-fetch-mode": "cors" }],
  ])("shows %s the default site", (_, headers) => {
    expect(pickSite(visit("/", headers), undefined, drawPips)).toEqual({
      remember: false,
      site: DEFAULT_SITE,
    });
  });

  test("switches on request and cleans up the address", () => {
    const { redirect, ...rest } = pickSite(
      visit("/blog?site=pips&tag=git"),
      "cosmos"
    );

    expect(rest).toEqual({ remember: true, site: "pips" });
    expect(redirect?.href).toBe("https://felixs.dev/blog?tag=git");
    expect(pickSite(visit("/?site=random"), "cosmos", drawPips).site).toBe(
      "pips"
    );
  });
});

describe("edge function", () => {
  function run(path: string, cookie?: string, host = "felixs.dev") {
    const set: { name: string; value: string }[] = [];
    const cookies = {
      delete: () => undefined,
      get: () => cookie as string,
      set: (options: { name: string; value: string }) => set.push(options),
    };
    const request = new Request(`https://${host}${path}`, {
      headers: ARRIVING,
    });
    const result = pickAtEdge(request, {
      cookies: cookies as unknown as Parameters<
        typeof pickAtEdge
      >[1]["cookies"],
    });
    return { result, set };
  }

  test("only answers with an address", () => {
    expect(run("/blog?tag=git", "pips").result).toEqual(
      new URL("https://felixs.dev/_pips/blog/?tag=git")
    );
    expect(run("/", "cosmos").result).toBeUndefined();
    expect(run("/favicon.svg", "pips").result).toBeUndefined();
  });

  test("skips the redirect to the slash once the site is known", () => {
    expect(run("/blog", "cosmos").result).toEqual(
      new URL("https://felixs.dev/blog/")
    );
    expect(run("/blog/", "cosmos").result).toBeUndefined();
    expect(run("/", "pips").result).toEqual(
      new URL("https://felixs.dev/_pips/")
    );
  });

  test("never rewrites to a page it would draw a site for again", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    expect(run("/blog")).toEqual({
      result: undefined,
      set: [expect.objectContaining({ value: "cosmos" })],
    });
    random.mockReturnValue(0.99);
    expect(run("/blog").result).toEqual(
      new URL("https://felixs.dev/_pips/blog/")
    );
    random.mockRestore();
  });

  test.each(["trueberryless.org", "www.felixs.dev"])(
    "leaves the redirect of %s alone",
    (host) => {
      expect(run("/blog", "pips", host)).toEqual({
        result: undefined,
        set: [],
      });
    }
  );

  test("sets the cookie only when it picks", () => {
    expect(run("/", "pips").set).toEqual([]);
    expect(run("/").set).toMatchObject([{ name: "site" }]);
  });

  test("has no path that Netlify reads as every page", () => {
    expect(config.excludedPath).not.toContain("/*");
    expect(config.excludedPath).not.toContain("/.*");
  });

  test("redirects without being cached", () => {
    const { result, set } = run("/?site=pips");

    expect(set).toMatchObject([{ value: "pips" }]);
    expect((result as Response).status).toBe(302);
    expect((result as Response).headers.get("cache-control")).toBe("no-store");
  });
});

test("keeps the default site at the root", () => {
  expect(getBase(DEFAULT_SITE)).toBe("");
  expect(getBase("pips")).toBe("/_pips");
});

test("goes through the sites in a circle", () => {
  expect(getNextSite("cosmos")).toBe("pips");
  expect(getNextSite("pips")).toBe("cosmos");
});
