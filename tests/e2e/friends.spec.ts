import { expect, test, type Page } from "@playwright/test";

const SPOT = { x: 120, y: 420 };
const HOME = { name: "Send the dots home" };

test.skip(({ isMobile }) => isMobile, "Phones have no pointer to rest.");

test.beforeEach(({ context }) =>
  context.route("**/_server-islands/**", (route) => route.abort())
);

async function makeFriend(page: Page) {
  await page.mouse.move(SPOT.x - 30, SPOT.y);
  await page.mouse.move(SPOT.x, SPOT.y);
  await expect(page.locator("#dot")).toHaveAttribute("data-resting", "", {
    timeout: 8000,
  });
  await expect(page.locator(".friend")).toHaveCount(1);
  await expect
    .poll(async () => (await getBody(page).boundingBox())!.width)
    .toBeGreaterThan(42);
}

function getBody(page: Page) {
  return page.locator(".friend-body").first();
}

interface Seed {
  ground: string;
  x: number;
  y: number;
}

/** Opens a page where friends already live. */
async function openWithFriends(page: Page, path: string, seeds: Seed[]) {
  await page.goto(path);
  await page.evaluate(
    ([key, friends]) => {
      const now = Date.now();
      sessionStorage.setItem(
        "friends",
        JSON.stringify({
          [key]: friends.map((friend) => ({
            born: now,
            grown: now,
            level: 1,
            ...friend,
          })),
        })
      );
    },
    [path, seeds] as const
  );
  await page.reload();
  await expect(page.locator(".friend")).toHaveCount(seeds.length);
}

function countSaved(page: Page) {
  return page.evaluate(() => {
    const pages = JSON.parse(sessionStorage.getItem("friends") ?? "{}");
    return Object.values(pages).flat().length;
  });
}

test("a resting dot turns into a friend and leaves it behind", async ({
  page,
}) => {
  await page.goto("/books");
  await makeFriend(page);

  await page.mouse.move(SPOT.x + 160, SPOT.y + 60, { steps: 12 });
  await expect(page.locator("#dot")).not.toHaveAttribute("data-resting");
  await expect(page.locator(".friend")).toHaveCount(1);
  const body = (await getBody(page).boundingBox())!;
  expect(Math.abs(body.x + body.width / 2 - SPOT.x)).toBeLessThan(6);
});

test("a friend is still there after a reload, until it is sent home", async ({
  page,
}) => {
  await page.goto("/books");
  await makeFriend(page);
  await page.mouse.move(SPOT.x + 160, SPOT.y, { steps: 6 });
  await expect.poll(() => countSaved(page)).toBe(1);

  await page.reload();
  await expect(page.locator(".friend")).toHaveCount(1);

  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.getByRole("button", HOME).click();
  await expect(page.locator(".friend")).toHaveCount(0);
  await expect(page.getByRole("button", HOME)).toBeHidden();
});

test("a friend can be thrown and divides on a double click", async ({
  page,
}) => {
  await page.goto("/books");
  await makeFriend(page);
  await page.mouse.move(SPOT.x + 160, SPOT.y, { steps: 6 });

  await page.mouse.move(SPOT.x, SPOT.y);
  await page.mouse.down();
  await page.mouse.move(SPOT.x + 40, SPOT.y - 120, { steps: 8 });
  await page.mouse.up();
  await expect
    .poll(async () => (await getBody(page).boundingBox())!.y)
    .toBeLessThan(SPOT.y - 100);

  await expect
    .poll(async () => {
      const before = (await getBody(page).boundingBox())!;
      await page.waitForTimeout(100);
      const after = (await getBody(page).boundingBox())!;
      return Math.hypot(after.x - before.x, after.y - before.y);
    })
    .toBeLessThan(1);
  const body = (await getBody(page).boundingBox())!;
  await page.mouse.dblclick(body.x + body.width / 2, body.y + body.height / 2);
  await expect(page.locator(".friend")).toHaveCount(2);
});

test("text and links keep the dot a dot", async ({ page }) => {
  await page.goto("/books");
  await page.locator(".page-description").hover({ position: { x: 20, y: 8 } });
  await page.waitForTimeout(4600);

  await expect(page.locator(".friend")).toHaveCount(0);
});

test("friends make room for each other", async ({ page }) => {
  await openWithFriends(
    page,
    "/books",
    [0, 1, 2, 3].map((index) => ({
      ground: "page",
      x: -500 + index * 6,
      y: 420,
    }))
  );

  await expect
    .poll(() =>
      page.evaluate(() => {
        const middles = [...document.querySelectorAll(".friend-body")].map(
          (body) => {
            const { height, width, x, y } = body.getBoundingClientRect();
            return { x: x + width / 2, y: y + height / 2 };
          }
        );
        const gaps = middles.flatMap((a, index) =>
          middles.slice(index + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y))
        );
        return Math.min(...gaps);
      })
    )
    .toBeGreaterThan(55);
});

test("friends move exactly with the content of the landing page", async ({
  page,
}) => {
  await page.setViewportSize({ height: 800, width: 1280 });
  await openWithFriends(page, "/", [
    { ground: "hero", x: -300, y: 60 },
    { ground: "story-1", x: 300, y: 600 },
  ]);

  const getGap = (friend: number, content: string) =>
    page.evaluate(
      ([index, selector]) => {
        const top = (element: Element | null | undefined) =>
          element?.getBoundingClientRect().top ?? 0;
        const ground = document
          .querySelectorAll(".friend")
          [index]?.closest(".friends-ground");
        return top(ground) - top(document.querySelector(selector));
      },
      [friend, content] as const
    );

  const before = await getGap(0, "h1");
  await page.evaluate(() => scrollTo({ behavior: "instant", top: 240 }));
  await expect.poll(() => getGap(0, "h1")).toBeCloseTo(before, 0);

  const story = page.locator(".friends-ground").nth(1);
  await expect(story).toBeHidden();
  await page.getByRole("button", { name: "Building" }).click();
  await expect(story.locator(".friend-body")).toBeVisible();
  await expect.poll(() => getGap(1, ".stories-stage")).toBeCloseTo(0, 0);
  await page.getByRole("button", { name: "Listening" }).click();
  await expect(story.locator(".friend-body")).toBeHidden();
});
