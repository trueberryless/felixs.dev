import { describe, expect, test, vi } from "vitest";

import pickAtEdge, { config } from "../edge/pick-site.ts";
import { createCookie, drawSite, isPage, pickSite } from "../pick.ts";
import {
  DEFAULT_SITE,
  SITE_NAMES,
  SITES,
  type SiteName,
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
  const now = Date.UTC(2026, 11, 27, 12);
  const draw = drawPips;
  const ago = (minutes: number, site: SiteName = "cosmos") =>
    createCookie(site, now - minutes * 60_000);
  const inPage = { ...ARRIVING, "sec-fetch-site": "same-origin" };

  test("draws once somebody arrives, and remembers it", () => {
    expect(pickSite(visit("/"), undefined, { draw, now })).toEqual({
      cookie: createCookie("pips", now),
      isDrawn: true,
      site: "pips",
    });
  });

  test("keeps the site for the whole visit", () => {
    expect(pickSite(visit("/blog"), ago(1), { draw, now })).toEqual({
      isDrawn: false,
      site: "cosmos",
    });
  });

  test("counts the break from the last page", () => {
    const { cookie, site } = pickSite(visit("/blog"), ago(179), { draw, now });

    expect(site).toBe("cosmos");
    expect(cookie).toBe(createCookie("cosmos", now));
  });

  test("draws again after the break", () => {
    expect(pickSite(visit("/"), ago(181), { draw, now })).toMatchObject({
      isDrawn: true,
      site: "pips",
    });
  });

  test.each([
    ["links", inPage],
    ["links without a reload", { "sec-fetch-mode": "cors" }],
  ])("never changes an open page through %s", (_, headers) => {
    expect(pickSite(visit("/blog", headers), ago(600), { draw, now })).toEqual({
      cookie: createCookie("cosmos", now),
      isDrawn: false,
      site: "cosmos",
    });
  });

  test.each(["retired.1798370000", "pips", "pips.soon", ""])(
    "draws again for the cookie %j",
    (cookie) => {
      expect(pickSite(visit("/"), cookie, { draw, now }).isDrawn).toBe(true);
    }
  );

  test.each([
    ["bots", { ...ARRIVING, "user-agent": "Googlebot/2.1" }],
    ["link previews", { "user-agent": "Slack" }],
    ["open pages", inPage],
    ["prefetches", { "sec-fetch-mode": "cors" }],
  ])("shows %s without a cookie the default site", (_, headers) => {
    expect(pickSite(visit("/", headers), undefined, { draw, now })).toEqual({
      isDrawn: false,
      site: DEFAULT_SITE,
    });
  });

  test("switches on request and cleans up the address", () => {
    const { cookie, redirect, site } = pickSite(
      visit("/blog?site=pips&tag=git"),
      ago(1),
      { now }
    );

    expect(site).toBe("pips");
    expect(cookie).toBe(createCookie("pips", now));
    expect(redirect?.href).toBe("https://felixs.dev/blog?tag=git");
    expect(pickSite(visit("/?site=random"), ago(1), { draw, now }).site).toBe(
      "pips"
    );
  });
});

describe("edge function", () => {
  function run(path: string, site?: SiteName, host = "felixs.dev") {
    const set: { name: string; value: string }[] = [];
    const cookies = {
      delete: () => undefined,
      get: () => (site ? createCookie(site) : "") as string,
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
      set: [
        expect.objectContaining({
          value: expect.stringMatching(/^cosmos\./),
        }),
      ],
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

    expect(set).toMatchObject([{ value: expect.stringMatching(/^pips\./) }]);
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
