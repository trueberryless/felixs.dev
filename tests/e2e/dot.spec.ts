import { devices, expect, test, type Page } from "@playwright/test";

const LINK = ".page-description a";

async function movePointerTo(page: Page, selector: string) {
  const target = page.locator(selector).first();
  await target.waitFor();
  await target.hover();
}

// The footer slides into place until then, away from a waiting pointer.
async function scrollToEnd(page: Page) {
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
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

  test("fits a book in 3D", async ({ page }) => {
    await page.goto("/404");
    await page.locator(".back-link").evaluate((link) => {
      link.insertAdjacentHTML(
        "afterend",
        `<a id="book" data-dot style="display: block; width: 140px; margin: 40px auto">
          <div class="book-3d" style="--t: 24px; position: relative; height: 210px; transform-style: preserve-3d; transform: perspective(1000px) rotateY(-35deg) rotateX(15deg)"></div>
        </a>`
      );
    });
    await movePointerTo(page, "#book");
    await expect(page.locator("#dot")).toHaveAttribute("data-kind", "solid");

    await expect
      .poll(() =>
        page.evaluate(() => {
          const body = document.querySelector<HTMLElement>(".dot-body")!;
          const { bottom, left, right, top } = body.getBoundingClientRect();
          const corners = [...document.querySelectorAll(".book-3d span")].map(
            (corner) => corner.getBoundingClientRect()
          );
          const xs = corners.map(({ x }) => x);
          const ys = corners.map(({ y }) => y);
          const margins = [
            Math.min(...xs) - left,
            right - Math.max(...xs),
            Math.min(...ys) - top,
            bottom - Math.max(...ys),
          ];
          return Math.max(...margins.map((margin) => Math.abs(margin - 7)));
        })
      )
      .toBeLessThan(0.5);
    await expect(page.locator(".dot-body")).toHaveCSS("clip-path", /^polygon/);
  });

  test("gives footer links room at the sides", async ({ page }) => {
    await page.goto("/books");
    await scrollToEnd(page);
    await movePointerTo(page, "footer .text-links a");
    const link = (await page
      .locator("footer .text-links a")
      .first()
      .boundingBox())!;

    await expect
      .poll(async () => {
        const box = (await page.locator(".dot-body").boundingBox())!;
        return link.x - box.x;
      })
      .toBeCloseTo(9, 0);
  });

  test("goes around the words of a wide link", async ({ page }) => {
    await page.goto("/404");
    await page
      .locator(".back-link")
      .evaluate((link) =>
        link.insertAdjacentHTML(
          "afterend",
          `<a id="title" href="/" style="display: block; width: 500px; text-align: left"><span>Short title</span></a>`
        )
      );
    await movePointerTo(page, "#title span");
    const words = (await page.locator("#title span").boundingBox())!;

    await expect
      .poll(async () => {
        const box = (await page.locator(".dot-body").boundingBox())!;
        return Math.abs(box.width - words.width - 18);
      })
      .toBeLessThan(1);
  });

  test("wraps only the name in the header", async ({ page }) => {
    await page.goto("/books");
    await movePointerTo(page, ".logo");

    await expect
      .poll(async () => {
        const name = (await page.locator(".logo").boundingBox())!;
        const box = (await page.locator(".dot-body").boundingBox())!;
        return Math.abs(box.width - name.width - 18);
      })
      .toBeLessThan(1);
    await expect
      .poll(async () => {
        const name = (await page.locator(".logo").boundingBox())!;
        const box = (await page.locator(".dot-body").boundingBox())!;
        return Math.abs(box.y + box.height / 2 - name.y - name.height / 2);
      })
      .toBeLessThan(0.3);
    expect((await page.locator(".logo").boundingBox())!.width).toBeLessThan(
      140
    );
  });

  test("keeps its looks when the page's styles are replaced", async ({
    page,
  }) => {
    await page.goto("/books");
    await movePointerTo(page, LINK);
    await page.evaluate(() => {
      for (const style of document.head.querySelectorAll(
        "style, link[rel='stylesheet']"
      ))
        style.remove();
    });

    await expect(page.locator("#dot")).toHaveCSS("border-top-width", "0px");
    await expect(page.locator("#dot")).toHaveCSS("width", "0px");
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

  test("starts over when the browser brings the page back", async ({
    page,
  }) => {
    await page.goto("/books");
    await movePointerTo(page, LINK);
    await expect(page.locator("html")).toHaveClass(/has-dot/);

    await page.evaluate(() =>
      dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }))
    );
    await expect(page.locator("html")).not.toHaveClass(/has-dot/);

    await movePointerTo(page, ".back-link");
    await expect(page.locator("html")).toHaveClass(/has-dot/);
  });

  test("leaves a window that is not in use alone", async ({ page }) => {
    await page.goto("/books");
    await page.evaluate(() => {
      document.hasFocus = () => false;
    });
    await movePointerTo(page, LINK);

    await expect(page.locator("html")).not.toHaveClass(/has-dot/);
  });

  test("gives the system cursor back on request and remembers it", async ({
    page,
  }) => {
    await page.goto("/books");
    await scrollToEnd(page);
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
