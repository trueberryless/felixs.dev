import { devices, expect, test, type Page } from "@playwright/test";

const LINK = ".page-description a";

async function movePointerTo(page: Page, selector: string) {
  const target = page.locator(selector).first();
  await target.waitFor();
  await target.hover();
}

// Nothing here needs live data, which can take a while.
test.beforeEach(({ context }) =>
  context.route("**/_server-islands/**", (route) => route.abort())
);

test.describe("dot cursor", () => {
  test.skip(({ isMobile }) => isMobile, "Phones have no pointer to follow.");

  test("takes over from the system cursor and turns into what it is over", async ({
    page,
  }) => {
    await page.goto("/books");
    const dot = page.locator("#dot");

    await movePointerTo(page, LINK);
    await expect(page.locator("html")).toHaveClass(/has-dot/);
    await expect(dot).toHaveAttribute("data-kind", "wrap");

    await movePointerTo(page, ".nav-links a");
    await expect(dot).toHaveAttribute("data-kind", "wrap");

    await movePointerTo(page, ".back-link");
    await expect(dot).toHaveAttribute("data-kind", "wrap");
  });

  test("covers a button exactly", async ({ page }) => {
    await page.goto("/404");
    await movePointerTo(page, ".back-link");
    const button = (await page.locator(".back-link").boundingBox())!;

    await expect
      .poll(async () => {
        const box = (await page.locator(".dot-body").boundingBox())!;
        return Math.max(
          ...(["height", "width", "x", "y"] as const).map((side) =>
            Math.abs(box[side] - button[side])
          )
        );
      })
      .toBeLessThan(1);
  });

  test("stays a dot over things that move by themselves", async ({ page }) => {
    await page.goto("/404");
    await page
      .locator(".back-link")
      .evaluate((link) => link.setAttribute("data-reacts", ""));
    await movePointerTo(page, ".back-link");

    await expect(page.locator("#dot")).toHaveAttribute("data-kind", "dot");
    await expect
      .poll(async () => (await page.locator(".dot-body").boundingBox())!.width)
      .toBeLessThan(20);
  });

  test("stays exactly at the pointer", async ({ page }) => {
    await page.goto("/books");
    await page.mouse.move(20, 500);
    for (const x of [200, 400, 600]) await page.mouse.move(x, 700);

    await expect
      .poll(async () => {
        const box = (await page.locator(".dot-body").boundingBox())!;
        return Math.hypot(
          box.x + box.width / 2 - 600,
          box.y + box.height / 2 - 700
        );
      })
      .toBeLessThan(1);
  });

  test("survives a page change", async ({ page }) => {
    await page.goto("/books");
    await movePointerTo(page, '.nav-links a[href="/uses"]');
    await page.mouse.down();
    await page.mouse.up();

    await expect(page).toHaveURL("/uses");
    await expect(page.locator("html")).toHaveClass(/has-dot/);
    await expect(page.locator("#dot")).toHaveCount(1);
  });

  test("gives the system cursor back on request and remembers it", async ({
    page,
  }) => {
    await page.goto("/books");
    await page.getByRole("button", { name: "Use my own cursor" }).click();
    await expect(page.locator("html")).not.toHaveClass(/has-dot/);

    await page.reload();
    await movePointerTo(page, LINK);
    await expect(page.locator("html")).not.toHaveClass(/has-dot/);
    await expect(
      page.getByRole("button", { name: "Use the dot as cursor" })
    ).toBeVisible();
  });

  for (const media of [
    { reducedMotion: "reduce" },
    { forcedColors: "active" },
    { contrast: "more" },
  ] as const) {
    test(`leaves the system cursor alone with ${JSON.stringify(media)}`, async ({
      page,
    }) => {
      await page.emulateMedia(media);
      await page.goto("/books");
      await movePointerTo(page, LINK);

      await expect(page.locator("html")).not.toHaveClass(/has-dot/);
    });
  }
});

test("never shows the dot on touch screens", async ({ browser }) => {
  const { defaultBrowserType: _, ...phone } = devices["Pixel 7"];
  const context = await browser.newContext(phone);
  await context.route("**/_server-islands/**", (route) => route.abort());
  const page = await context.newPage();
  await page.goto("/books");
  await page.locator(LINK).scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Menu" }).tap();

  await expect(page.locator("#dot")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Use my own cursor" })
  ).toBeHidden();
  await context.close();
});

test.describe("opening", () => {
  test("writes the name and ends on a full stop that plays it again", async ({
    page,
  }) => {
    await page.goto("/");
    const root = page.locator("html");

    await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(
      "Felix Schneider"
    );
    await expect(root).not.toHaveAttribute("data-naming", { timeout: 10_000 });

    await page.getByRole("button", { name: "Play the opening again" }).click();
    await expect(root).toHaveAttribute("data-naming");
    await expect(root).not.toHaveAttribute("data-naming", { timeout: 10_000 });
  });

  test("hands its only dot to the pointer", async ({ isMobile, page }) => {
    test.skip(isMobile, "Phones have no pointer to follow.");
    await page.goto("/");
    await page.mouse.move(300, 600);
    await page.mouse.move(340, 620);

    await expect(page.locator("html")).toHaveClass(/has-dot/);
    await expect(page.locator("html")).not.toHaveAttribute("data-naming");
    await expect(page.locator("[data-name-dot]")).toHaveCSS(
      "background-color",
      "rgba(0, 0, 0, 0)"
    );
    await expect(page.locator("[data-letter]").last()).toHaveCSS(
      "opacity",
      "1"
    );
  });

  test("is skipped with reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    await expect(page.locator("html")).not.toHaveAttribute("data-naming");
    await expect(page.locator("[data-letter]").first()).toHaveCSS(
      "opacity",
      "1"
    );
  });
});
