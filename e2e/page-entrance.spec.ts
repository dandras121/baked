import { expect, test, type Page } from "@playwright/test";

// The page entrance (Bohoka 2026-12-13 / 12-14, DEVIATIONS): a new page rises in from the bottom over the old one,
// which stays on screen until it is covered, and bounces off the header two or three times, each smaller, in under
// 1 s; it starts at once. With view transitions (Chromium here) the browser moves a picture of the new screen; without
// them (`noViewTransitions`) the content itself rises. Not after the menu (ANIM-03), Back / Forward, between checkout
// steps (ANIM-18), or with reduced motion.

type Sample = {
  /** The new screen's picture is not shown (it has the header's place empty); the new page's content is. */
  pictures: {
    newScreen: string;
    oldPage: string;
    backdrop: string;
  };
  at: number[];
  /** 100 ms in: the rise starts slowly, so most of the way is still ahead (not a jump). */
  early: number;
  /** The old page's picture: shown, fully, until the new one covers it (480 ms), then gone. */
  old: { display: string; atStart: string; covered: string };
  startedAfter: number;
  total: number;
};
type W = {
  __entrances: number;
  /** Every view transition started, with the entrance or not. */
  __transitions: number;
  __down: number;
  __sample?: Sample;
};

/** Counts the entrances (view transitions started, or the fallback's animation) and samples the first one. */
async function watch(page: Page, noViewTransitions = false) {
  await page.addInitScript((off) => {
    const w = window as unknown as W;
    w.__entrances = 0;
    w.__transitions = 0;
    w.__down = 0;
    document.addEventListener(
      "pointerdown",
      () => (w.__down = performance.now()),
      true,
    );
    if (off) {
      delete (Document.prototype as Partial<Document>).startViewTransition;
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        if ((this as Element).matches?.("[data-page-content]")) w.__entrances++;
        return animate.apply(this, args);
      };
      return;
    }
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = ((arg: StartViewTransitionOptions) => {
      const startedAfter = performance.now() - w.__down;
      w.__transitions++;
      const vt = start(arg);
      vt.ready.then(() => {
        const html = document.documentElement;
        // React starts one for every page change; only those with the entrance count.
        if (html.dataset.entering === undefined) return;
        w.__entrances++;
        const named = (name: string, pe: string) =>
          document
            .getAnimations()
            .find(
              (a) =>
                (a as CSSAnimation).animationName === name &&
                (a.effect as KeyframeEffect).pseudoElement === pe,
            );
        // Only screen-sized pictures move: the new page's content (its own picture, cut at one screen) over the old
        // screen.
        const a = named("bbl-page-entrance", "::view-transition-new(page)");
        const cover = named(
          "bbl-page-entrance-cover",
          "::view-transition-old(root)",
        );
        if (!a || !cover || w.__sample) return;
        const pe = "::view-transition-new(page)";
        const y = (ms: number) => {
          a.currentTime = ms;
          return parseFloat(
            getComputedStyle(html, pe).translate.split(" ")[1] ?? "0",
          );
        };
        const oldOpacity = (ms: number) => {
          cover.currentTime = ms;
          return getComputedStyle(html, "::view-transition-old(root)").opacity;
        };
        a.pause();
        cover.pause();
        const shown = (p: string) => getComputedStyle(html, p).display;
        w.__sample = {
          pictures: {
            newScreen: shown("::view-transition-new(root)"),
            oldPage: shown("::view-transition-old(page)"),
            backdrop: getComputedStyle(html, "::view-transition")
              .backgroundColor,
          },
          at: [0, 480, 600, 720, 790, 860, 900].map(y),
          early: y(100),
          old: {
            display: getComputedStyle(html, "::view-transition-old(root)")
              .display,
            atStart: oldOpacity(0),
            covered: oldOpacity(520),
          },
          startedAfter,
          total: a.effect!.getComputedTiming().endTime as number,
        };
        a.currentTime = 0;
        cover.currentTime = 0;
        a.play();
        cover.play();
      });
      return vt;
    }) as typeof document.startViewTransition;
  }, noViewTransitions);
}
const read = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as W;
    return {
      entrances: w.__entrances,
      transitions: w.__transitions,
      sample: w.__sample,
    };
  });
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
const settledPage = (page: Page) =>
  page.waitForFunction(() => !document.documentElement.dataset.entering, {
    timeout: 2000,
  });

test("a new page rises over the old one at once, bounces off the header and settles in under 1 s", async ({
  page,
}, testInfo) => {
  await watch(page);
  await page.goto("/cakes");
  await page.waitForLoadState("networkidle"); // the links are prefetched, as for a visitor who reads for a moment
  expect((await read(page)).entrances).toBe(0); // not on the first load
  await openAnotherPage(page, testInfo.project.name === "desktop");
  await expect.poll(async () => (await read(page)).sample).toBeTruthy();
  const { entrances, sample } = await read(page);
  expect(entrances).toBe(1);
  const s = sample!;
  expect(s.total).toBeLessThan(1000);
  // It starts within a few frames of the press: no wait, no empty screen.
  expect(s.startedAfter).toBeLessThan(250);
  // The old page stays on screen under the new one until it is covered.
  expect(s.old).toEqual({ display: "block", atStart: "1", covered: "0" });
  // The new page is its content's picture, at most one screen high, and reaching past the bottom of the screen; behind
  // it, white (the gap under the header in the bounces).
  expect(s.pictures).toMatchObject({
    newScreen: "none",
    oldPage: "none",
    backdrop: "rgb(255, 255, 255)",
  });
  // From the bottom of the screen (its top at the screen's bottom edge), to the header at 480 ms, then 3 bounces.
  const header = await page
    .locator("[data-site-header]")
    .evaluate((h) => h.getBoundingClientRect().bottom);
  const height = page.viewportSize()!.height;
  expect(Math.abs(s.at[0] - (height - header))).toBeLessThanOrEqual(1);
  expect(s.early).toBeGreaterThan(s.at[0] * 0.95);
  expect(s.at[1]).toBeCloseTo(0, 0);
  expect(s.at[2]).toBeGreaterThan(s.at[4]);
  expect(s.at[4]).toBeGreaterThan(s.at[6]);
  expect(s.at[6]).toBeGreaterThan(0);
  expect(s.at[3]).toBeCloseTo(0, 0);
  expect(s.at[5]).toBeCloseTo(0, 0);
  await settledPage(page);
  expect(await offset(page)).toBe(0);
});

test("while the entrance runs, the new page's content picture is one screen high and starts under the header", async ({
  page,
}) => {
  // Safari takes the screen's picture only down to its toolbar; the content's own picture reaches behind it. Its top is
  // the page's own top, white on every public page, like the backdrop of the bounces.
  for (const path of ["/cakes", "/bespoke", "/about", "/allergens"]) {
    await page.goto(path);
    const r = await page.evaluate(() => {
      const root = document.documentElement;
      const content = document.querySelector<HTMLElement>(
        "[data-page-content]",
      )!;
      root.dataset.entering = "";
      const box = content.getBoundingClientRect();
      const name = getComputedStyle(content).viewTransitionName;
      const header = document
        .querySelector("[data-site-header]")!
        .getBoundingClientRect().bottom;
      const under = document
        .elementsFromPoint(5, header + 2)
        .map((e) => getComputedStyle(e).backgroundColor)
        .find((c) => c !== "rgba(0, 0, 0, 0)");
      delete root.dataset.entering;
      return {
        name,
        top: box.top - header,
        reachesBelow: box.bottom >= innerHeight,
        oneScreen: box.height <= Math.max(innerHeight, screen.height) + 1,
        under,
      };
    });
    expect(r, path).toEqual({
      name: "page",
      top: 0,
      reachesBelow: true,
      oneScreen: true,
      under: "rgb(255, 255, 255)",
    });
  }
});

test("without view transitions the content itself rises, and nothing is left clipped", async ({
  page,
}, testInfo) => {
  await watch(page, true);
  await page.goto("/cakes");
  await openAnotherPage(page, testInfo.project.name === "desktop");
  expect((await read(page)).entrances).toBe(1);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await expect.poll(() => offset(page), { timeout: 2500 }).toBe(0);
  await expect(page.locator("[data-entering]")).toHaveCount(0);
});

test("Back and Forward open the page without the entrance or any view transition", async ({
  page,
}, testInfo) => {
  await watch(page);
  await page.goto("/cakes");
  await openAnotherPage(page, testInfo.project.name === "desktop");
  await expect.poll(async () => (await read(page)).entrances).toBe(1);
  await settledPage(page);
  await page.goBack();
  await expect(page).toHaveURL(/\/cakes$/);
  await page.goForward();
  await expect(page).not.toHaveURL(/\/cakes$/);
  await page.waitForTimeout(300);
  // No view transition at all on the history steps: nothing to picture first.
  expect(await read(page)).toMatchObject({ entrances: 1, transitions: 1 });
});

test("reduced motion: the new page is simply there", async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await watch(page);
  await page.goto("/cakes");
  await openAnotherPage(page, testInfo.project.name === "desktop");
  await page.waitForTimeout(300);
  expect(await read(page)).toMatchObject({ entrances: 0, transitions: 0 });
  expect(await offset(page)).toBe(0);
});

test("the phone / tablet menu keeps its own reveal (ANIM-03), without the entrance or any view transition", async ({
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
  // No view transition: the menu's page change is as quick as before the entrance (Bohoka 2026-12-14).
  expect(await read(page)).toMatchObject({ entrances: 0, transitions: 0 });
});

test("the tab title is never empty while the new page comes in; then it is the new page's own", async ({
  page,
}) => {
  await page.goto("/contact");
  await page.evaluate(() => {
    const w = window as unknown as { titles: string[] };
    w.titles = [];
    const note = () => w.titles.push(document.title);
    new MutationObserver(note).observe(document, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  });
  await page.getByRole("link", { name: "Find my order →" }).click();
  await expect(page).toHaveTitle("Find my order — Baked by Linda");
  await expect
    .poll(() => page.evaluate(() => document.querySelectorAll("title").length))
    .toBe(1);
  const titles = await page.evaluate(
    () => (window as unknown as { titles: string[] }).titles,
  );
  expect(titles.filter((t) => !t.trim())).toEqual([]);
});
