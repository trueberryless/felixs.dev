import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const pages = [
  { heading: "Blog", path: "/blog", title: /Blog/ },
  { heading: "Books", path: "/books", title: /Books/ },
  { heading: "Music", path: "/music", title: /Music/ },
  { heading: "Events", path: "/events", title: /Events/ },
  { heading: "Open Source", path: "/projects", title: /Projects/ },
  { heading: "Resume", path: "/resume", title: /Resume/ },
  { heading: "Uses", path: "/uses", title: /Uses/ },
];

test.describe("home page", () => {
  test("introduces Felix and leads into every section", async ({ page }) => {
    await page.goto("/");

    await expect(page).toHaveTitle("Felix Schneider");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Read the blog" })
    ).toBeVisible();
    // Streams in once the repository export is downloaded.
    await expect(
      page.getByRole("link", { name: "Dig into my music" })
    ).toBeVisible({ timeout: 30_000 });
  });

  test("links to the neighbours in every webring", async ({ page }) => {
    await page.goto("/");
    const dial = page.getByRole("group", { name: "Webrings" });
    const go = "https://webring.space/go/did:plc:pbjvqaziagcyv2vqodldn5op";
    const from = "?from=https%3A%2F%2Ffelixs.dev%2F";
    const rings = { Astro: "3n4uttliouc2a", ATproto: "3n4wy57qzgp25" };

    for (const [ring, rkey] of Object.entries(rings)) {
      await expect(
        dial.getByRole("link", { name: `Previous site in the ${ring} webring` })
      ).toHaveAttribute("href", `${go}/${rkey}/prev${from}`);
      await expect(
        dial.getByRole("link", { name: `Next site in the ${ring} webring` })
      ).toHaveAttribute("href", `${go}/${rkey}/next${from}`);
    }
  });

  test("has the canonical url and the Open Graph image", async ({ page }) => {
    await page.goto("/");

    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      "https://felixs.dev/"
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      "https://felixs.dev/_pips/og-image.png"
    );
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
      "href",
      "/_pips/favicon.svg"
    );
  });
});

for (const { heading, path, title } of pages) {
  test.describe(path, () => {
    test("renders the heading even when the data is not available", async ({
      page,
    }) => {
      await page.goto(path);

      await expect(page).toHaveTitle(title);
      await expect(
        page.getByRole("heading", { level: 1, name: heading })
      ).toBeVisible();
    });
  });
}

test("the pips of the posts look at the pointer", async ({
  isMobile,
  page,
}) => {
  test.skip(isMobile, "Phones have no pointer to look at.");
  await page.goto("/");
  const chart = page.locator("pip-onlookers svg");
  // Streams in with the posts.
  await expect(chart).toBeAttached({ timeout: 30_000 });
  await chart.evaluate((element) =>
    element.scrollIntoView({ block: "center" })
  );
  const eyes = chart.locator("[data-eyes]").first();
  const getLook = () =>
    eyes.evaluate((element) => Number.parseFloat(element.style.translate));

  const box = (await chart.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(10, y);
  await expect.poll(getLook).toBeLessThan(-1);
  await page.mouse.move(box.x + box.width + 150, y, { steps: 5 });
  await expect.poll(getLook).toBeGreaterThan(1);
});

test.describe("using story", () => {
  test("searches what I use", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const search = page.getByLabel("Search what I use");
    // Streams in with the using.is records.
    await expect(search).toBeVisible({ timeout: 30_000 });

    const results = page
      .getByRole("list", { name: "Results" })
      .getByRole("link");
    await expect(results).toHaveCount(5);
    const first = await results.first().textContent();
    await search.fill(first?.trim().split(/\s+/)[0] ?? "");
    await expect(results.first()).toHaveText(first ?? "");

    // Typing goes unnoticed until the script of the search is there.
    await expect(async () => {
      await search.fill("");
      await search.fill("no such thing at all");
      await expect(page.getByText("Nothing like that, yet.")).toBeVisible({
        timeout: 500,
      });
    }).toPass();
    await expect(results).toHaveCount(0);
  });
});

test("shows the not found page", async ({ page }) => {
  const response = await page.goto("/does-not-exist");

  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { level: 1, name: "404" })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Return to Home" })
  ).toBeVisible();
});

test("only serves the debug page in development", async ({ request }) => {
  expect((await request.get("/debug")).status()).toBe(404);
});

test("floats a post's cover beside its text", async ({ isMobile, page }) => {
  test.skip(isMobile, "Phones show the cover in the list.");
  await page.goto("/blog");
  const post = page.locator(".post-link[data-cover]").first();
  await post.waitFor({ timeout: 30_000 });
  await post.locator(".post-title").hover();

  await expect(page.locator("#dot")).toHaveAttribute("data-kind", "dot");
  const cover = page.locator("[data-preview]");
  await expect
    .poll(async () => (await cover.boundingBox())!.width)
    .toBeGreaterThan(230);
  await expect
    .poll(async () => {
      const box = (await cover.boundingBox())!;
      const title = (await post.locator(".post-title").boundingBox())!;
      return box.x - title.x - title.width;
    })
    .toBeGreaterThan(0);
});

test.describe("blog post", () => {
  test("shows a not found state for unknown posts", async ({ page }) => {
    const response = await page.goto("/blog/zzzzzzzzzzzzz");

    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { level: 1, name: "Post not found" })
    ).toBeVisible();
  });
});

test("shows how far a post is read", async ({ page }) => {
  await page.goto("/blog/3mpvwzmluok2z");
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));

  await expect
    .poll(() =>
      page
        .locator(".post-progress")
        .evaluate((bar) => bar.getBoundingClientRect().width / innerWidth)
    )
    .toBeGreaterThan(0.95);
});

test.describe("accessibility", () => {
  for (const path of [
    "/",
    "/blog",
    "/blog/3mpvwzmluok2z",
    "/books",
    "/music",
    "/events",
    "/projects",
    "/resume",
    "/uses",
    "/404",
  ]) {
    test(`${path} has no violations`, async ({ page }) => {
      // axe would catch sections mid-fade, so reduced motion shows them
      // settled.
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(path);
      await page.waitForLoadState("networkidle");

      const { violations } = await new AxeBuilder({ page })
        .exclude(".year-watermark")
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();

      expect(
        violations.map(
          ({ id, nodes }) =>
            `${id}: ${nodes.map(({ target }) => target.join(" ")).join(", ")}`
        )
      ).toEqual([]);
    });
  }
});

test("has no horizontal overflow", async ({ page }) => {
  await page.goto("/");

  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
  );

  expect(overflow).toBeLessThanOrEqual(0);
});

// 320 is a small phone, 200 and 136 are the largest and smallest Apple Watch.
for (const width of [320, 200, 136]) {
  test.describe(`at ${width} pixels wide`, () => {
    test.use({ viewport: { height: 800, width } });

    for (const path of [
      "/",
      "/blog",
      "/books",
      "/music",
      "/events",
      "/projects",
      "/resume",
      "/uses",
      "/404",
    ]) {
      test(`${path} keeps its content inside the screen`, async ({ page }) => {
        await page.goto(path);
        await page.waitForLoadState("networkidle");

        const offscreen = await page.evaluate(() => {
          // What still flies in is not there yet.
          for (const animation of document.getAnimations())
            if (
              Number.isFinite(
                Number(animation.effect?.getComputedTiming().endTime)
              )
            )
              animation.finish();
          const viewportWidth = document.documentElement.clientWidth;
          return (
            [...document.querySelectorAll("header *, main *, footer *")]
              .filter(
                (element) => !element.closest('[aria-hidden="true"], .sr-only')
              )
              .filter(
                (element) => getComputedStyle(element).visibility !== "hidden"
              )
              // Rows that scroll sideways on purpose, like the range picker.
              .filter((element) => {
                for (
                  let parent = element.parentElement;
                  parent;
                  parent = parent.parentElement
                ) {
                  if (
                    ["auto", "scroll"].includes(
                      getComputedStyle(parent).overflowX
                    )
                  )
                    return false;
                }
                return true;
              })
              // Wide charts scroll inside their own container on purpose.
              .filter(
                (element) => !element.closest('[role="region"][tabindex="0"]')
              )
              .filter((element) => {
                const { height, left, right } = element.getBoundingClientRect();
                return height > 0 && (right > viewportWidth + 1 || left < -1);
              })
              .map(
                (element) =>
                  `${element.tagName.toLowerCase()}.${[...element.classList].join(".")}`
              )
          );
        });

        expect(offscreen).toEqual([]);
      });
    }

    test("keeps the open menu inside the screen", async ({ page }) => {
      await page.goto("/");
      await page.getByRole("button", { name: "Menu" }).click();

      for (const link of await page
        .getByRole("navigation", { name: "Main Navigation" })
        .getByRole("link")
        .all()) {
        await expect(link).toBeInViewport({ ratio: 1 });
      }
    });
  });
}

test.describe("mobile menu", () => {
  test.use({ viewport: { height: 800, width: 375 } });

  test("hides the collapsed links from keyboard and screen reader users", async ({
    page,
  }) => {
    await page.goto("/");

    const toggle = page.getByRole("button", { name: "Menu" });
    const navigation = page.locator("#main-navigation");

    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(navigation).toHaveJSProperty("inert", true);

    await toggle.click();

    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(navigation).toHaveJSProperty("inert", false);

    await page.keyboard.press("Escape");

    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();
  });
});
