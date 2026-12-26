import { expect, test, type Page } from "@playwright/test";

const SPOT = { x: 130, y: 430 };

test.beforeEach(({ context }) =>
  context.route("**/_server-islands/**", (route) => route.abort())
);

/** The next nudge the page sends to the shared world. */
async function waitForNudge(page: Page, type: string) {
  const request = await page.waitForRequest(
    (candidate) =>
      candidate.url().endsWith("/api/world") &&
      candidate.method() === "POST" &&
      candidate.postDataJSON().nudge.type === type,
    { timeout: 20_000 }
  );
  return request.postDataJSON().nudge as { island: string; x?: number };
}

/** Moves the pointer in steps with pauses, like a hand would. */
async function draw(page: Page, points: { x: number; y: number }[]) {
  for (const { x, y } of points) {
    await page.mouse.move(x, y);
    await page.waitForTimeout(12);
  }
}

function getCircle({ x, y }: { x: number; y: number }) {
  return Array.from({ length: 41 }, (_, index) => ({
    x: x + Math.cos((index / 40) * 2 * Math.PI) * 60,
    y: y + Math.sin((index / 40) * 2 * Math.PI) * 60,
  }));
}

test.describe("with a mouse", () => {
  test.skip(({ isMobile }) => isMobile, "Phones have no pointer to rest.");

  test("a resting dot turns into a Pip that flies home for everyone", async ({
    browser,
    page,
  }) => {
    await page.goto("/books");
    await page.mouse.move(SPOT.x - 30, SPOT.y);
    await page.mouse.move(SPOT.x, SPOT.y);
    await expect(page.locator("#dot")).toHaveAttribute("data-resting", "", {
      timeout: 8000,
    });
    await page.waitForTimeout(700);

    const movedIn = waitForNudge(page, "move-in");
    await page.mouse.move(SPOT.x + 160, SPOT.y + 60, { steps: 12 });
    await expect(page.locator("#dot")).not.toHaveAttribute("data-resting");
    expect((await movedIn).island).toBe("reading");

    const visitor = await browser.newPage();
    await visitor.goto("/books");
    await expect(
      visitor.locator('[data-island="reading"] .pip').first()
    ).toBeAttached();
    await visitor.close();
  });

  test("stroking the grass plants something there", async ({ page }) => {
    await page.goto("/uses");
    const island = page.locator('[data-island="using"]');
    await island.scrollIntoViewIfNeeded();
    await expect(island.locator(".pips-ground")).toBeAttached();
    const box = (await island.boundingBox())!;
    const y = box.y + box.height * 0.38;
    const planted = waitForNudge(page, "plant");
    await draw(
      page,
      Array.from({ length: 60 }, (_, index) => ({
        x: box.x + box.width * 0.5 + Math.sin(index / 4) * 110,
        y,
      }))
    );

    const { island: where, x } = await planted;
    expect(where).toBe("using");
    expect(Math.abs((x ?? 0) - 0.5)).toBeLessThan(0.2);
  });

  test("drawing a circle on open sky brings a rainbow", async ({ page }) => {
    await page.goto("/books");
    await expect(page.locator(".pips-ground").first()).toBeAttached();
    const shining = waitForNudge(page, "shine");
    await draw(page, getCircle(SPOT));

    await expect(page.locator(".island-rainbow")).toBeAttached();
    expect((await shining).island).toBe("reading");
  });

  test("circling over content does nothing", async ({ page }) => {
    await page.goto("/books");
    await expect(page.locator(".pips-ground").first()).toBeAttached();
    const text = (await page.locator(".page-description").boundingBox())!;
    await draw(page, getCircle({ x: text.x + 120, y: text.y + 12 }));
    await page.waitForTimeout(300);

    await expect(page.locator(".island-rainbow")).toHaveCount(0);
  });

  test("text and links keep the dot a dot", async ({ page }) => {
    await page.goto("/books");
    await page
      .locator(".page-description")
      .hover({ position: { x: 20, y: 8 } });
    await page.waitForTimeout(4600);

    await expect(page.locator("#dot")).not.toHaveAttribute("data-resting");
  });
});

test("visitors who play together get a campfire, a boat and a bridge", async ({
  isMobile,
  page,
  request,
}) => {
  const visit = (island: string, visitor: number) =>
    request.post("/api/world", {
      data: {
        nudge: { island, type: "plant", x: 0.2 },
        visitor: `00000000-0000-4000-8000-00000000090${visitor}`,
      },
    });
  for (const visitor of [1, 2, 3]) {
    await visit("working", visitor);
    await visit("meeting", visitor);
  }
  await page.setViewportSize({ height: 900, width: isMobile ? 390 : 1440 });
  await page.goto("/");

  const island = page.locator('[data-island="meeting"]');
  await expect(island.locator('[data-kind="campfire"]')).toBeAttached();
  await expect(island.locator('[data-kind="picnic"]')).toBeAttached();
  await expect(island.locator(".boat")).toBeAttached();
  const bridge = page.locator(".stop", { has: island }).locator(".bridge");
  await expect(bridge).toBeAttached();
  await expect(bridge).toBeVisible({ visible: !isMobile });
});

test("islands are never bare, even without scripts", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/");

  await expect(page.locator('[data-island="arrival"] .thing')).toHaveCount(7);
  await context.close();
});

test("the world only listens to nudges it understands", async ({ request }) => {
  const visitor = "00000000-0000-4000-8000-0000000000aa";
  const send = (nudge: unknown, from = visitor) =>
    request.post("/api/world", { data: { nudge, visitor: from } });

  const plant = { island: "social", type: "plant", x: 0.5 };
  expect((await send({ ...plant, island: "mars" })).status()).toBe(400);
  expect((await send(plant, "somebody")).status()).toBe(400);
  const response = await send(plant);
  expect(response.status()).toBe(200);
  const world = await response.json();
  expect(Object.keys(world).toSorted()).toEqual([
    "pips",
    "rainbows",
    "things",
    "together",
  ]);
  expect(JSON.stringify(world)).not.toContain(visitor);
});
