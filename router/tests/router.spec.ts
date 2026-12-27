import { type Page, expect, test } from "@playwright/test";

import { createCookie } from "../pick.ts";
import { DEFAULT_SITE, SITE_NAMES, getBase, getNextSite } from "../sites.ts";

const ROUTES = ["/blog", "/books", "/music", "/events", "/projects", "/uses"];

const getSite = async (page: Page) =>
  (await page.context().cookies())
    .find(({ name }) => name === "site")
    ?.value.split(".")[0];

for (const site of SITE_NAMES) {
  test(`${site} stays for the whole visit and only loads its own files`, async ({
    page,
  }) => {
    const foreign: string[] = [];
    const failed: string[] = [];
    page.on("response", (response) => {
      const url = new URL(response.url());
      if (url.hostname !== "127.0.0.1") return;
      if (response.status() >= 400) failed.push(url.pathname);
      if (!url.pathname.startsWith("/_")) return;
      const owner =
        SITE_NAMES.find(
          (name) =>
            name !== DEFAULT_SITE &&
            url.pathname.startsWith(`${getBase(name)}/`)
        ) ?? DEFAULT_SITE;
      if (owner !== site) foreign.push(url.pathname);
    });

    await page.goto(`/?site=${site}`);
    await expect(page).toHaveURL("/");
    expect(await getSite(page)).toBe(site);

    for (const route of ROUTES) {
      await page.evaluate((path) => {
        document
          .querySelector<HTMLAnchorElement>(`header a[href="${path}"]`)
          ?.click();
      }, route);
      await expect(page).toHaveURL(route);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        `https://felixs.dev${route}/`
      );
      await expect(
        page
          .locator(`header a[href="${route}"]`)
          .and(page.locator('[aria-current="page"], .active'))
          .first()
      ).toBeAttached();
    }
    await page.reload();

    expect(await getSite(page)).toBe(site);
    expect(foreign).toEqual([]);
    expect(failed).toEqual([]);
  });
}

test("remembers the first draw", async ({ page }) => {
  await page.goto("/");
  const site = await getSite(page);

  expect(SITE_NAMES).toContain(site);
  await page.goto("/blog");
  expect(await getSite(page)).toBe(site);
});

test("bots always get the default site", async ({ request }) => {
  const response = await request.get("/", {
    headers: { "Sec-Fetch-Mode": "navigate", "User-Agent": "Googlebot/2.1" },
  });

  expect(response.headers()["set-cookie"]).toBeUndefined();
  expect(await response.text()).not.toContain("/_pips/");
});

test("unknown pages are not found on every site", async ({ page }) => {
  for (const site of SITE_NAMES) {
    await page.goto(`/?site=${site}`);
    expect((await page.goto("/nowhere"))?.status()).toBe(404);
  }
});

for (const path of ["/blog", "/blog/3mpvwzmluok2z"]) {
  test(`the footer switches ${path} to the other site and back`, async ({
    page,
  }) => {
    const icon = page.locator('link[rel="icon"]');
    const link = page.getByRole("link", { name: "Show another version" });
    await page.goto(`${path}?site=${DEFAULT_SITE}`);

    let site = DEFAULT_SITE;
    for (let index = 0; index < SITE_NAMES.length; index++) {
      await link.hover();
      await page.waitForTimeout(300);
      expect(await getSite(page)).toBe(site);

      site = getNextSite(site) ?? site;
      await link.click();
      await expect(icon).toHaveAttribute(
        "href",
        `${getBase(site)}/favicon.svg`
      );
      await expect(page).toHaveURL(path);
      expect(await getSite(page)).toBe(site);
    }
  });
}

test("a page that was left open for hours keeps its site", async ({ page }) => {
  await page.goto("/blog?site=pips");
  await page.context().addCookies([
    {
      domain: "127.0.0.1",
      name: "site",
      path: "/",
      value: createCookie("pips", Date.now() - 5 * 60 * 60 * 1000),
    },
  ]);
  await page.locator('header a[href="/books"]').click();

  await expect(page).toHaveURL("/books");
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
    "href",
    "/_pips/favicon.svg"
  );
});
