import { expect, test, type Page } from "@playwright/test";

// The page entrance (Bohoka 2026-12-13, DEVIATIONS): a new page rises in from the bottom and bounces off the header
// two or three times, each smaller, in under 1 s. Not after the menu (ANIM-03), Back / Forward, between checkout
// steps (ANIM-18), or with reduced motion.

/** Counts the entrances: every animation started on the content under the header. */
async function watch(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __entrances: number };
    w.__entrances = 0;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      if ((this as Element).matches?.("[data-page-content]")) w.__entrances++;
      return animate.apply(this, args);
    };
  });
}
const entrances = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __entrances: number }).__entrances,
  );
/** The content's offset from its place, in px (0 when settled). */
const offset = (page: Page) =>
  page.evaluate(() => {
    const t = getComputedStyle(
      document.querySelector("[data-page-content]")!,
    ).transform;
    return t === "none" ? 0 : new DOMMatrix(t).m42;
  });

/** A link to another page: the desktop navigation, or the footer's on phone and tablet (the menu has ANIM-03). */
async function openAnotherPage(page: Page, isDesktop: boolean) {
  if (isDesktop)
    await page
      .locator("header")
      .getByRole("link", { name: "About Linda" })
      .click();
  else await page.locator('footer a[href="/allergens"]').first().click();
  await expect(page).toHaveURL(isDesktop ? /\/about$/ : /\/allergens$/);
}

test("a new page rises in from the bottom, bounces off the header and settles in under 1 s", async ({
  page,
}, testInfo) => {
  await watch(page);
  await page.goto("/cakes");
  expect(await entrances(page)).toBe(0); // not on the first load
  await openAnotherPage(page, testInfo.project.name === "desktop");
  expect(await entrances(page)).toBe(1);
  const run = await page.evaluate(() => {
    const a = document.querySelector("[data-page-content]")!.getAnimations()[0];
    a.pause();
    const at = (ms: number) => {
      a.currentTime = ms;
      return new DOMMatrix(
        getComputedStyle(document.querySelector("[data-page-content]")!)
          .transform,
      ).m42;
    };
    const header = document
      .querySelector("[data-page-content]")!
      .previousElementSibling!.getBoundingClientRect().bottom;
    const frames = [0, 360, 480, 600, 670, 740, 780].map(at);
    const total = a.effect!.getComputedTiming().endTime as number;
    a.finish();
    return { frames, total, header, height: innerHeight };
  });
  expect(run.total).toBeLessThan(1000);
  // Starts with the content's top at the bottom of the screen, touches the header at 360 ms, then 3 bounces.
  expect(
    Math.abs(run.frames[0] - (run.height - run.header)),
  ).toBeLessThanOrEqual(1);
  expect(run.frames[1]).toBeCloseTo(0, 0);
  expect(run.frames[2]).toBeGreaterThan(run.frames[4]);
  expect(run.frames[4]).toBeGreaterThan(run.frames[6]);
  expect(run.frames[6]).toBeGreaterThan(0);
  expect(run.frames[3]).toBeCloseTo(0, 0);
  expect(run.frames[5]).toBeCloseTo(0, 0);
  expect(await offset(page)).toBe(0);
  // Nothing is clipped once it has settled.
  await expect(page.locator("[data-entering]")).toHaveCount(0);
});

test("the page settles on its own, without layout shift", async ({
  page,
}, testInfo) => {
  await page.goto("/cakes");
  await openAnotherPage(page, testInfo.project.name === "desktop");
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await expect.poll(() => offset(page), { timeout: 1500 }).toBe(0);
  await expect(page.locator("[data-entering]")).toHaveCount(0);
});

test("Back and Forward open the page without the entrance", async ({
  page,
}, testInfo) => {
  await watch(page);
  await page.goto("/cakes");
  await openAnotherPage(page, testInfo.project.name === "desktop");
  expect(await entrances(page)).toBe(1);
  await page.goBack();
  await expect(page).toHaveURL(/\/cakes$/);
  await page.goForward();
  await expect(page).not.toHaveURL(/\/cakes$/);
  await page.waitForTimeout(300);
  expect(await entrances(page)).toBe(1);
});

test("reduced motion: the new page is simply there", async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await watch(page);
  await page.goto("/cakes");
  await openAnotherPage(page, testInfo.project.name === "desktop");
  expect(await entrances(page)).toBe(0);
  expect(await offset(page)).toBe(0);
});

test("the phone / tablet menu keeps its own reveal (ANIM-03), without the entrance", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "desktop", "the menu is below 1120 px");
  await watch(page);
  await page.goto("/gallery");
  await page.locator("[data-menu-button]").click();
  const menu = page.getByRole("navigation", { name: "Menu" });
  await expect(menu.getByRole("link", { name: "Home" })).toBeFocused();
  await menu.getByRole("link", { name: "Cakes", exact: true }).click();
  await expect(page).toHaveURL(/\/cakes$/);
  await expect(page.locator("#site-menu")).toBeHidden({ timeout: 3000 });
  expect(await entrances(page)).toBe(0);
});
