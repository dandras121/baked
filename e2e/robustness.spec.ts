import { expect, test, type Locator, type Page } from "@playwright/test";

// Bug fixes of 2026-12-11 (Bohoka): stuck hovers, hover growth running off the screen, the first tap lost while
// the page's code was still loading, the hero stopping, the inline head scripts breaking each other.

const scaleOf = (l: Locator) =>
  l.evaluate((el) => {
    const m = getComputedStyle(el).transform;
    return m === "none" ? 1 : parseFloat(/matrix\(([^,]+)/.exec(m)![1]);
  });
const noMascot = (page: Page) =>
  page.addInitScript(() => sessionStorage.setItem("bbl:mascot-seen", "1"));

test.describe("with a mouse", () => {
  test.beforeEach(({}, testInfo) =>
    test.skip(testInfo.project.name !== "desktop"),
  );

  test("a gallery tile never stays grown after the lightbox closes", async ({
    page,
  }) => {
    await noMascot(page);
    await page.goto("/gallery");
    const tile = page.locator("ul button[data-pressable]").first();
    const content = tile.locator("[data-pressable-content]");
    for (const close of ["Escape", "button"] as const) {
      await tile.scrollIntoViewIfNeeded();
      const b = (await tile.boundingBox())!;
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, {
        steps: 3,
      });
      await page.waitForTimeout(300);
      await page.mouse.down();
      await page.mouse.up();
      const dialog = page.locator("dialog[open]");
      await expect(dialog).toBeVisible();
      await page.waitForTimeout(600);
      if (close === "Escape") await page.keyboard.press("Escape");
      else await dialog.getByRole("button", { name: /close/i }).first().click();
      await expect(dialog).toBeHidden();
      await page.waitForTimeout(500);
      await page.mouse.move(3, 400, { steps: 2 });
      await page.waitForTimeout(600);
      expect(await scaleOf(content), `after ${close}`).toBeCloseTo(1, 3);
      await expect(page.locator("[data-raised]")).toHaveCount(0);
    }
  });

  test("a grown element shrinks back when the cursor leaves the window", async ({
    page,
  }) => {
    await page.goto("/dev/motion");
    const button = page.getByTestId("button");
    const b = (await button.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(450);
    expect(await scaleOf(button)).toBeCloseTo(1.1, 2);
    // The window loses the cursor and the focus without a pointerout on the button (another app on top).
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await page.waitForTimeout(450);
    expect(await scaleOf(button)).toBeCloseTo(1, 3);
  });

  test("hover growth stays on the screen: edge-to-edge cards and a full-width button in a narrow window", async ({
    page,
  }) => {
    await noMascot(page);
    await page.setViewportSize({ width: 402, height: 900 });
    const inside = async (target: Locator, hoverOn: Locator) => {
      await hoverOn.scrollIntoViewIfNeeded();
      const b = (await hoverOn.boundingBox())!;
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.waitForTimeout(500);
      const r = await target.evaluate((el) => {
        const q = el.getBoundingClientRect();
        return [q.left, q.right, document.documentElement.clientWidth];
      });
      expect(r[0]).toBeGreaterThanOrEqual(-0.5);
      expect(r[1]).toBeLessThanOrEqual(r[2] + 0.5);
      await page.mouse.move(1, 1);
      await page.waitForTimeout(400);
    };
    await page.goto("/cakes");
    const cards = page.locator("[data-cake-card]");
    await inside(cards.nth(0), cards.nth(0));
    await inside(cards.nth(1), cards.nth(1));
    // The card still grows (towards the room it has), only less where there is none.
    await page.goto("/cakes/the-lothian");
    const add = page.getByRole("button", { name: /Add to your order/ });
    await inside(add.locator("[data-pressable-content]").or(add).first(), add);
  });
});

test("the first tap works while the page's code is still loading (menu)", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "phone");
  await noMascot(page);
  // The page's scripts arrive 1.5 s late: the button is on screen before it can work.
  await page.route("**/_next/static/chunks/**/*.js", async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await page.goto("/faq", { waitUntil: "commit" });
  const button = page.locator("[data-menu-button]").first();
  await button.waitFor({ state: "visible" });
  const early = await button.evaluate(
    (el) => !Object.keys(el).some((k) => k.startsWith("__reactProps")),
  );
  expect(early, "tapped before the button was ready").toBe(true);
  await button.click({ noWaitAfter: true });
  await expect(page.locator("html")).toHaveAttribute("data-menu-open", "", {
    timeout: 15_000,
  });
});

test("the first press works while the page's code is still loading (Add to your order)", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop");
  await noMascot(page);
  await page.route("**/_next/static/chunks/**/*.js", async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await page.goto("/cakes/the-lothian", { waitUntil: "commit" });
  const add = page.getByRole("button", { name: /Add to your order/ });
  await add.waitFor({ state: "visible" });
  await add.click({ noWaitAfter: true });
  // The JavaScript sheet asks (not the page posted without JavaScript).
  await expect(
    page.locator("dialog[open]").getByRole("button", {
      name: "Yes, keep it plain",
    }),
  ).toBeVisible({ timeout: 15_000 });
  expect(page.url()).not.toContain("?");
});

test("the inline head scripts keep their names to themselves", async ({
  page,
}) => {
  await page.goto("/");
  const leaked = await page.evaluate(() =>
    [
      "late",
      "go",
      "start",
      "smooth",
      "hold",
      "play",
      "ready",
      "n",
      "D",
      "w",
    ].filter((k) => k in window),
  );
  expect(leaked).toEqual([]);
});

test("the hero keeps advancing after the page scrolls away under a still cursor", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop");
  await noMascot(page);
  await page.goto("/");
  const slider = page.locator("[data-hero-slider]");
  // The mouse rests on a control (a link on the slide), which pauses the slides.
  const link = page
    .getByTestId("hero")
    .getByRole("link", { name: "Start enquiry" });
  const b = (await link.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 3 });
  await expect(slider).not.toHaveAttribute("data-autoplay");
  await page.evaluate(() => window.scrollTo(0, 2000));
  await expect(slider).toHaveAttribute("data-autoplay", "");
  // …and when the window loses the cursor while it rests on the control.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.move(b.x + b.width / 2 + 2, b.y + b.height / 2);
  await expect(slider).not.toHaveAttribute("data-autoplay");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(slider).toHaveAttribute("data-autoplay", "");
});
