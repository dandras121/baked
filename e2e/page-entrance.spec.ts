import { expect, test, type Page } from "@playwright/test";

// The page entrance (Bohoka 2026-12-13 / 12-14, DEVIATIONS): a new page rises in from the bottom over the old one,
// which stays on screen until it is covered, and bounces off the header two or three times, each smaller, in under
// 1 s; it starts at once. With view transitions (Chromium here) the live new page rises while a picture of the old
// screen is cut away above it; without them (`noViewTransitions`) the content itself rises over nothing. Not after the menu (ANIM-03), Back / Forward, between checkout
// steps (ANIM-18), or with reduced motion.

type Sample = {
  /** Only the old screen is pictured: the new page is live (html's name is off while it rises). */
  rootName: string;
  at: number[];
  /** 100 ms in: the rise starts slowly, so most of the way is still ahead (not a jump). */
  early: number;
  /** At 940 ms (the motion's end), 1400 and 1879 ms: resting in place. */
  rest: number[];
  /**
   * The old page's picture: shown, cut away from below as the new page rises (its frame's lower edge, px from the
   * screen's top), nothing left at 480 ms; the picture itself stays put (its frame's move and its own add up to 0).
   */
  old: { display: string; edge: number[]; still: number[] };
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
        const named = (name: string, pe: string | null) =>
          document
            .getAnimations()
            .find(
              (a) =>
                (a as CSSAnimation).animationName === name &&
                (a.effect as KeyframeEffect).pseudoElement === pe,
            );
        const a = named("bbl-page-entrance", null);
        const cover = named(
          "bbl-page-entrance-uncover",
          "::view-transition-image-pair(root)",
        );
        const hold = named(
          "bbl-page-entrance-hold",
          "::view-transition-old(root)",
        );
        if (!a || !cover || !hold || w.__sample) return;
        const content = (a.effect as KeyframeEffect).target!;
        const y = (ms: number) => {
          a.currentTime = ms;
          return parseFloat(
            getComputedStyle(content).translate.split(" ")[1] ?? "0",
          );
        };
        // A pseudo's translate may stay a calc() with a %: resolved on a stand-in of the same height.
        const probe = document.createElement("div");
        probe.style.cssText =
          "position:fixed;top:0;left:0;width:1px;visibility:hidden";
        document.body.append(probe);
        const ty = (pe: string) => {
          const style = getComputedStyle(html, pe);
          probe.style.height = style.height;
          probe.style.translate = style.translate;
          return probe.getBoundingClientRect().top;
        };
        const pair = "::view-transition-image-pair(root)";
        const at = (ms: number) => {
          cover.currentTime = ms;
          hold.currentTime = ms;
          const frame = ty(pair);
          return {
            edge: frame + parseFloat(getComputedStyle(html, pair).height),
            still: frame + ty("::view-transition-old(root)"),
          };
        };
        a.pause();
        cover.pause();
        hold.pause();
        w.__sample = {
          rootName: html.style.viewTransitionName,
          at: [0, 480, 600, 720, 790, 860, 900].map(y),
          early: y(100),
          rest: [940, 1400, 1879].map(y),
          old: {
            display: getComputedStyle(html, "::view-transition-old(root)")
              .display,
            edge: [0, 240, 480, 520, 900, 1879].map((ms) => at(ms).edge),
            still: [0, 240, 480, 900].map((ms) => at(ms).still),
          },
          startedAfter,
          total: a.effect!.getComputedTiming().endTime as number,
        };
        a.currentTime = 0;
        cover.currentTime = 0;
        hold.currentTime = 0;
        a.play();
        cover.play();
        hold.play();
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
  // The motion is over at 940 ms (under 1 s); the run then rests in place till the page lets it go (page-entrance.css).
  expect(s.total).toBe(1880);
  expect(s.rest.map((v) => Math.round(v))).toEqual([0, 0, 0]);
  // It starts within a few frames of the press: no wait, no empty screen.
  expect(s.startedAfter).toBeLessThan(250);
  // The new page is live; the old screen's picture is cut away from below as it rises, all gone at 480 ms.
  expect(s.rootName).toBe("none");
  expect(s.old.display).toBe("block");
  expect(s.old.still.map(Math.round)).toEqual([0, 0, 0, 0]);
  // From the bottom of the screen (its top at the screen's bottom edge), to the header at 480 ms, then 3 bounces.
  const header = await page
    .locator("[data-site-header]")
    .evaluate((h) => h.getBoundingClientRect().bottom);
  const height = page.viewportSize()!.height;
  expect(Math.abs(s.at[0] - (height - header))).toBeLessThanOrEqual(1);
  // The old picture's lower edge is the new page's top: the screen's bottom, then up to the header, and stays there.
  const [e0, e240, e480, e520, e900, eRest] = s.old.edge;
  expect(Math.abs(e0 - height)).toBeLessThanOrEqual(1);
  expect(e240).toBeLessThan(e0);
  expect(e240).toBeGreaterThan(e480);
  expect([e480, e520, e900, eRest].map(Math.round)).toEqual(
    Array(4).fill(Math.round(header)),
  );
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

test("while the entrance runs, the new page is live and the gap under the header in the bounces is white", async ({
  page,
}) => {
  // Safari cuts view-transition pictures at its bottom toolbar; the live page is drawn behind it as always. The gap
  // under the header in the bounces is white like the top of every public page.
  for (const path of ["/cakes", "/bespoke", "/about", "/allergens"]) {
    await page.goto(path);
    const r = await page.evaluate(() => {
      const root = document.documentElement;
      const content = document.querySelector<HTMLElement>(
        "[data-page-content]",
      )!;
      root.dataset.entering = "";
      const frame = getComputedStyle(content.parentElement!);
      const header = document
        .querySelector("[data-site-header]")!
        .getBoundingClientRect().bottom;
      const under = document
        .elementsFromPoint(5, header + 2)
        .map((e) => getComputedStyle(e).backgroundColor)
        .find((c) => c !== "rgba(0, 0, 0, 0)");
      const r = {
        pictured: getComputedStyle(content).viewTransitionName,
        gap: frame.backgroundColor,
        overflow: frame.overflow,
        under,
      };
      delete root.dataset.entering;
      return r;
    });
    expect(r, path).toEqual({
      pictured: "none",
      gap: "rgb(255, 255, 255)",
      overflow: "clip",
      under: "rgb(255, 255, 255)",
    });
  }
});

test("going back to a page already seen (by a link) rises over the old page's picture too, every time", async ({
  page,
}) => {
  // Next.js shows a page already seen again without rendering it anew; the transition's cue lives in the layout, so
  // it starts every time (it used to on the first visit only: the old page vanished at once; Bohoka 2026-12-14).
  await watch(page);
  await page.goto("/allergens");
  await page.waitForLoadState("networkidle");
  const route = ["/privacy", "/allergens", "/privacy", "/allergens"];
  for (const [i, path] of route.entries()) {
    await page.locator(`footer a[href="${path}"]`).first().click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect.poll(async () => (await read(page)).entrances).toBe(i + 1);
    await settledPage(page);
  }
});

test("from a page scrolled down, the new page opens at its top, even when its pushed-down content starts below the screen", async ({
  page,
}) => {
  // The iPhone opened the new page half-way down and jumped back at the end (Bohoka's video 2026-12-14): Next.js
  // scrolled to where the pushed-down content was. Here the content is pushed further than the screen, as there.
  await page.goto("/faq");
  await page.addStyleTag({
    content: ":root { --entrance-from: calc(100dvh + 40px) !important; }",
  });
  const link = page.getByRole("link", { name: "Get in touch" }).first();
  await link.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(300);
  await link.click();
  await expect(page).toHaveURL(/\/contact$/);
  const during = await page.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const ys: number[] = [];
        const look = () => {
          if (document.documentElement.dataset.entering !== undefined)
            ys.push(scrollY);
          if (ys.length < 10) requestAnimationFrame(look);
          else resolve(ys);
        };
        look();
      }),
  );
  expect(during).toEqual(Array(10).fill(0));
  await settledPage(page);
  expect(await page.evaluate(() => scrollY)).toBe(0);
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
