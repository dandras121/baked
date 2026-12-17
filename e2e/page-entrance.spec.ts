import { expect, test, type Page } from "@playwright/test";

// The page entrance (Bohoka 2026-12-13 / 12-14, DEVIATIONS): a new page rises in from the bottom over the old one,
// which stays on screen, exactly as it was (a still copy of it), until it is covered, and bounces off the header two
// or three times, each smaller, in under 1 s; it starts at once. No view transition (browser pictures) at all:
// Safari cut them at its toolbar, dropped them as the toolbar changed size (a white flash) and moved them out of step
// on the iPad (Bohoka's videos 2026-12-14). Not after the menu (ANIM-03), Back / Forward, between checkout steps
// (ANIM-18), a cake card (card-to-page), or with reduced motion.

type Sample = {
  at: number[];
  /** 100 ms in: the rise starts slowly, so most of the way is still ahead (not a jump). */
  early: number;
  /** At 940 ms (the motion's end), 1400 and 1879 ms: resting in place. */
  rest: number[];
  /** The old page's copy: where it stands against where the old page stood, its cut (under the header), its
   * opacity at 0, 470, 490 and 900 ms, and that it is out of the way. */
  old: {
    shift: number[];
    clip: string;
    opacity: number[];
    inert: boolean;
    hidden: string | null;
  };
  startedAfter: number;
  total: number;
};
type W = {
  __entrances: number;
  /** Every view transition started (there are none). */
  __transitions: number;
  __down: number;
  /** The old page's content on screen at the press. */
  __was?: { left: number; top: number; width: number };
  __sample?: Sample;
};

/** Counts the entrances (html[data-entering] set) and samples the first one. */
async function watch(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as W;
    w.__entrances = 0;
    w.__transitions = 0;
    w.__down = 0;
    document.addEventListener(
      "pointerdown",
      () => {
        w.__down = performance.now();
        const r = document
          .querySelector("[data-page-content]")
          ?.getBoundingClientRect();
        if (r) w.__was = { left: r.left, top: r.top, width: r.width };
      },
      true,
    );
    const start = document.startViewTransition?.bind(document);
    if (start)
      document.startViewTransition = ((arg: StartViewTransitionOptions) => {
        w.__transitions++;
        return start(arg);
      }) as typeof document.startViewTransition;
    // The <html> element is not there yet when this runs: watch the document for it.
    new MutationObserver(() => {
      const html = document.documentElement;
      if (html.dataset.entering === undefined || html.dataset.seen) return;
      html.dataset.seen = "";
      w.__entrances++;
      if (w.__sample) return;
      const named = (name: string) =>
        document
          .getAnimations()
          .find((a) => (a as CSSAnimation).animationName === name);
      const a = named("bbl-page-entrance");
      const o = named("bbl-page-entrance-old");
      const frame = document.querySelector<HTMLElement>("[data-entrance-old]")!;
      const copy = frame.firstElementChild as HTMLElement | null;
      if (!a || !o || !copy) return;
      const content = (a.effect as KeyframeEffect).target!;
      const y = (ms: number) => {
        a.currentTime = ms;
        return parseFloat(
          getComputedStyle(content).translate.split(" ")[1] ?? "0",
        );
      };
      const fade = (ms: number) => {
        o.currentTime = ms;
        return Number(getComputedStyle(frame).opacity);
      };
      const r = copy.getBoundingClientRect();
      const was = w.__was!;
      a.pause();
      o.pause();
      w.__sample = {
        at: [0, 480, 600, 720, 790, 860, 900].map(y),
        early: y(100),
        rest: [940, 1400, 1879].map(y),
        old: {
          shift: [r.left - was.left, r.top - was.top, r.width - was.width],
          clip: frame.style.clipPath,
          opacity: [0, 470, 490, 900].map(fade),
          inert: copy.inert,
          hidden: copy.getAttribute("aria-hidden"),
        },
        startedAfter: performance.now() - w.__down,
        total: a.effect!.getComputedTiming().endTime as number,
      };
      a.currentTime = 0;
      o.currentTime = 0;
      a.play();
      o.play();
    }).observe(document, {
      attributes: true,
      subtree: true,
      attributeFilter: ["data-entering"],
    });
    // Each entrance is counted once (the mark goes with it).
    new MutationObserver(() => {
      const html = document.documentElement;
      if (html.dataset.entering === undefined) delete html.dataset.seen;
    }).observe(document, {
      attributes: true,
      subtree: true,
      attributeFilter: ["data-entering"],
    });
  });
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
/** The entrance is over and the old page's copy gone (data-entering is set empty: not a test of its value). */
const settledPage = (page: Page) =>
  page.waitForFunction(
    () =>
      document.documentElement.dataset.entering === undefined &&
      !document.querySelector("[data-entrance-old] > *"),
    undefined,
    { timeout: 4000 },
  );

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
  // It starts soon after the press: the old page's copy is first held on screen two frames, so it has surely been
  // drawn before the page goes to its top under it (page-change.ts); the screen never empties meanwhile.
  expect(s.startedAfter).toBeLessThan(400);
  // The old page stays exactly where it was (a still copy, out of the way, under the header) until the new page has
  // covered it at 480 ms; then it goes. No view transition at all.
  expect(s.old.shift.map(Math.round)).toEqual([0, 0, 0]);
  const header = await page
    .locator("[data-site-header]")
    .evaluate((h) => h.getBoundingClientRect().bottom);
  expect(s.old.clip).toBe(`inset(${header}px 0px 0px)`);
  expect(s.old.opacity).toEqual([1, 1, 0, 0]);
  expect(s.old).toMatchObject({ inert: true, hidden: "true" });
  expect((await read(page)).transitions).toBe(0);
  // From the bottom of the screen (its top at the screen's bottom edge), to the header at 480 ms, then 3 bounces.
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
  // Afterwards the copy is gone.
  await expect(page.locator("[data-entrance-old] > *")).toHaveCount(0);
});

test("on an iPhone or iPad the rise starts lower and the old page reaches as far, at the same speed", async ({
  page,
}, testInfo) => {
  // Behind Safari's bottom bar the screen goes on below the large viewport: the copy stopped there and the new page
  // had not yet come, a strip of the page's ground (Bohoka 2026-12-17). Safari's engine sets html[data-entrance-lead]
  // (page-entrance.tsx); here it is set by hand.
  test.skip(testInfo.project.name === "desktop", "the phone and tablet way");
  await page.goto("/cakes");
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => {
    document.documentElement.dataset.entranceLead = "";
  });
  await page.locator('footer a[href="/allergens"]').first().click();
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .some(
        (a) => (a as CSSAnimation).animationName === "bbl-page-entrance-lead",
      ),
  );
  const r = await page.evaluate(() => {
    const named = (name: string) =>
      document
        .getAnimations()
        .find((a) => (a as CSSAnimation).animationName === name)!;
    const a = named("bbl-page-entrance-lead");
    const o = named("bbl-page-entrance-old-lead");
    a.pause();
    o.pause();
    const content = (a.effect as KeyframeEffect).target as HTMLElement;
    const frame = document.querySelector<HTMLElement>("[data-entrance-old]")!;
    const y = (ms: number) => {
      a.currentTime = ms;
      return parseFloat(
        getComputedStyle(content).translate.split(" ")[1] ?? "0",
      );
    };
    const fade = (ms: number) => {
      o.currentTime = ms;
      return Number(getComputedStyle(frame).opacity);
    };
    const header = document
      .querySelector("[data-site-header]")!
      .getBoundingClientRect().bottom;
    const out = {
      header,
      screen: innerHeight,
      frame: frame.getBoundingClientRect().height,
      at: [0, 538, 998, 1995].map(y),
      opacity: [0, 530, 545].map(fade),
      total: a.effect!.getComputedTiming().endTime as number,
    };
    a.currentTime = 0;
    o.currentTime = 0;
    a.play();
    o.play();
    return out;
  });
  const way = r.screen - r.header;
  // 12 % further down, the copy as far; both below the screen's end.
  expect(Math.abs(r.at[0] - way * 1.12)).toBeLessThanOrEqual(1);
  expect(Math.abs(r.frame - (r.screen + way * 0.12))).toBeLessThanOrEqual(1);
  expect(r.header + r.at[0]).toBeGreaterThanOrEqual(r.frame - 1);
  // The same speed: 12 % more way in 12 % more time (538 ms to the header, 480 before); under 1 s in all.
  expect(r.at[0] / 538).toBeCloseTo(way / 480, 1);
  expect(r.at.slice(1).map(Math.round)).toEqual([0, 0, 0]);
  expect(r.total).toBe(1996);
  // The old page goes once covered.
  expect(r.opacity).toEqual([1, 1, 0]);
  await settledPage(page);
  expect(await offset(page)).toBe(0);
});

test("while the entrance runs, the gap under the header in the bounces is white", async ({
  page,
}) => {
  // The gap under the header in the bounces is white like the top of every public page.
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
        gap: frame.backgroundColor,
        overflow: frame.overflowY,
        under,
      };
      delete root.dataset.entering;
      return r;
    });
    expect(r, path).toEqual({
      gap: "rgb(255, 255, 255)",
      overflow: "clip",
      under: "rgb(255, 255, 255)",
    });
  }
});

test("going back to a page already seen (by a link) rises over the old page too, every time", async ({
  page,
}) => {
  // Next.js shows a page already seen again without rendering it anew; the entrance lives in the layout, so it runs
  // every time (it used to on the first visit only: the old page vanished at once; Bohoka 2026-12-14).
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

test("Back and Forward open the page without the entrance", async ({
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
  expect(await read(page)).toMatchObject({ entrances: 1, transitions: 0 });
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
  // The menu's page change is as quick as before the entrance (Bohoka 2026-12-14).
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
  await page.getByRole("link", { name: "Find my order" }).click();
  await expect(page).toHaveTitle("Find my order — Baked by Linda");
  await expect
    .poll(() => page.evaluate(() => document.querySelectorAll("title").length))
    .toBe(1);
  const titles = await page.evaluate(
    () => (window as unknown as { titles: string[] }).titles,
  );
  expect(titles.filter((t) => !t.trim())).toEqual([]);
});

test("a link from a page scrolled down: held till the old page's copy is surely drawn (two frames); then the page goes to its top under it, nothing else on screen changed; then the new page; all as before after", async ({
  page,
}, testInfo) => {
  // Nothing on screen but the page under the copy changes (Bohoka's iPad video 2026-12-14: the header and the copy,
  // set into the page for the jump, vanished and the page's top showed), and the jump waits till the copy has surely
  // been drawn: two frames (it waited 150 ms and 8 frames before: the start came late, Bohoka 2026-12-15).
  await page.addInitScript(() => {
    const w = window as unknown as { log: (string | number)[][] };
    w.log = [];
    document.addEventListener(
      "click",
      () => {
        const t0 = performance.now();
        const look = () => {
          const frame = document.querySelector<HTMLElement>(
            "[data-entrance-old]",
          )!;
          const header =
            document.querySelector<HTMLElement>("[data-site-header]")!;
          const f = getComputedStyle(frame);
          w.log.push([
            location.pathname,
            scrollY,
            frame.childElementCount,
            `${f.position} ${f.zIndex} ${f.willChange} ${f.top} ${f.left}`,
            header.getAttribute("style") ?? "",
            `${getComputedStyle(header).position} ${header.getBoundingClientRect().top}`,
            performance.now() - t0,
          ]);
          if (performance.now() - t0 < 3500) requestAnimationFrame(look);
        };
        look(); // in the click itself, after the page's own handlers
        requestAnimationFrame(look);
      },
      false,
    );
  });
  await page.goto("/cakes");
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(300);
  const desktop = testInfo.project.name === "desktop";
  await openAnotherPage(page, desktop);
  await settledPage(page);
  await page.waitForTimeout(1600);
  const log = await page.evaluate(
    () => (window as unknown as { log: (string | number)[][] }).log,
  );
  // Where the page was at the click (the click itself may have scrolled it a little to the link).
  const from = log[0][1] as number;
  expect(from).toBeGreaterThan(300);
  const to = desktop ? "/about" : "/allergens";
  const frame = "fixed 7 transform 0px 0px";
  const header = ["", "sticky 0"];
  // In the click itself: the copy on screen, nothing else changed yet.
  expect(log[0].slice(0, 6)).toEqual(["/cakes", from, 1, frame, ...header]);
  const top = log.findIndex((l) => l[1] === 0);
  const changed = log.findIndex((l) => l[0] === to);
  // The copy on screen two frames before the jump to the top (the first frame after the click draws it), and no
  // longer; the new page only after it.
  expect(top).toBeGreaterThanOrEqual(2);
  expect(top).toBeLessThanOrEqual(3);
  expect(changed).toBeGreaterThan(top);
  for (const l of log.slice(0, top))
    expect(l.slice(0, 2)).toEqual(["/cakes", from]);
  for (const l of log.slice(top, changed))
    expect(l.slice(0, 2)).toEqual(["/cakes", 0]);
  // From the click till the new page is in, the copy, its frame and the header stay exactly as they were.
  for (const l of log.slice(0, changed + 1))
    expect(l.slice(2, 6)).toEqual([1, frame, ...header]);
  // All as before after.
  expect(log.at(-1)!.slice(0, 6)).toEqual([to, 0, 0, frame, ...header]);
});

test("the old page's copy is seen only with its pictures in: the footer's wordmark and mascot never blink; the page's own pictures keep their settings", async ({
  page,
}, testInfo) => {
  // Bohoka's iPad video 2026-12-16: at a page change the footer's wordmark and mascot vanished for a few frames. WebKit
  // (every iPhone and iPad browser) left a copied picture blank while it looked it up again or asked the server about
  // it (copy.ts). As there, here every picture of the copy comes 120 ms after it is put on screen: the copy (its frame)
  // is not seen till they are in, and the page change goes on then.
  await page.addInitScript(() => {
    const LATE_MS = 120;
    const proto = HTMLImageElement.prototype;
    const complete = Object.getOwnPropertyDescriptor(proto, "complete")!;
    const decode = proto.decode;
    const since = new WeakMap<HTMLImageElement, number>();
    const late = (img: HTMLImageElement) => {
      if (!img.closest("[data-entrance-old]")) return 0;
      if (!since.has(img)) since.set(img, performance.now());
      return Math.max(0, LATE_MS - (performance.now() - since.get(img)!));
    };
    Object.defineProperty(proto, "complete", {
      configurable: true,
      get(this: HTMLImageElement) {
        return late(this) === 0 && complete.get!.call(this);
      },
    });
    proto.decode = function (this: HTMLImageElement) {
      const ms = late(this);
      if (!ms) return decode.call(this);
      return new Promise<void>((done) => setTimeout(done, ms + 1)).then(() =>
        decode.call(this),
      );
    };
    // Each frame from the click on: whether the copy is seen, its pictures in view, how many are in, and the page's
    // scroll.
    const w = window as unknown as { frames: number[][]; t0: number };
    w.frames = [];
    document.addEventListener(
      "click",
      () => {
        w.t0 = performance.now();
        const look = () => {
          const frame = document.querySelector<HTMLElement>(
            "[data-entrance-old]",
          )!;
          const copy = frame.firstElementChild;
          if (copy) {
            const inView = [...copy.querySelectorAll("img")].filter((img) => {
              const b = img.getBoundingClientRect();
              return b.width > 0 && b.bottom > 0 && b.top < innerHeight;
            });
            w.frames.push([
              Number(getComputedStyle(frame).opacity),
              inView.length,
              inView.filter((i) => i.complete && i.naturalWidth > 0).length,
              scrollY,
              performance.now() - w.t0,
            ]);
          }
          if (performance.now() - w.t0 < 1500) requestAnimationFrame(look);
        };
        look(); // in the click itself, after the page's own handlers
        requestAnimationFrame(look);
      },
      false,
    );
  });
  // A long page, scrolled to the foot (/bespoke on a desktop is the new flow's short first step since slice B8b).
  await page.goto("/faq");
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(400);
  const settings = () =>
    page
      .locator("footer img")
      .evaluateAll((imgs) =>
        imgs.map(
          (i) =>
            `${i.getAttribute("loading")} ${(i as HTMLImageElement).decoding}`,
        ),
      );
  const before = await settings();
  await openAnotherPage(page, testInfo.project.name === "desktop");
  await settledPage(page);
  const frames = await page.evaluate(
    () => (window as unknown as { frames: number[][] }).frames,
  );
  // In the click itself: the copy is on screen, unseen, its pictures in view (the footer's) not in yet. (Where the
  // page was at the click: the click itself may have scrolled it a little to the link.)
  const [opacity, inView, drawn, from] = frames[0];
  expect(from).toBeGreaterThan(300);
  expect(inView).toBeGreaterThan(0);
  expect(drawn).toBe(0);
  expect(opacity).toBe(0);
  // Never seen without its pictures: every frame it is seen in, they are all in.
  const seen = frames.filter(([o]) => o > 0);
  expect(seen.length).toBeGreaterThan(0);
  for (const [, all, ready] of seen) expect(ready).toBe(all);
  // Seen once they are in (120 ms, well before the 250 ms at the most), and nothing moves before: the page leaves
  // where it was only once the copy is seen.
  const first = frames.findIndex(([o]) => o > 0);
  expect(frames[first][4]).toBeGreaterThanOrEqual(120);
  expect(frames[first][4]).toBeLessThan(250);
  for (const f of frames.slice(0, first)) expect(f[3]).toBe(from);
  expect(await settings()).toEqual(before);
});

/** A plain click on the footer's link to `path`, where it is (the page not scrolled to it first). */
const clickFooterLink = (page: Page, path: string) =>
  page
    .locator(`footer a[href="${path}"]`)
    .first()
    .evaluate((a) => (a as HTMLAnchorElement).click());

/** The terms page (the longest of the footer's) opened inside the app (from the home page), scrolled down. Returns
 * where it is. */
async function termsScrolledDown(page: Page) {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await clickFooterLink(page, "/terms");
  await expect(page).toHaveURL(/\/terms$/);
  await settledPage(page);
  await expect(page.locator("[data-entrance-old] > *")).toHaveCount(0);
  await page.evaluate(() =>
    scrollTo(0, Math.min(900, document.body.scrollHeight - innerHeight - 50)),
  );
  await page.waitForTimeout(300);
  const from = await page.evaluate(() => scrollY);
  expect(from).toBeGreaterThan(300);
  return from;
}

test("Back after a page change from a page scrolled down shows that page where it was", async ({
  page,
}) => {
  // The page goes to its top under the old page's copy before the new page's history entry is made: the browser
  // would keep the top as its place (Back opened it at its top). The place is kept for Back instead.
  const from = await termsScrolledDown(page);
  await clickFooterLink(page, "/privacy");
  await expect(page).toHaveURL(/\/privacy$/);
  await settledPage(page);
  await page.goBack();
  await expect(page).toHaveURL(/\/terms$/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(from);
  // From here on the browser keeps the places itself, as usual.
  expect(await page.evaluate(() => history.scrollRestoration)).toBe("auto");
  await page.goForward();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/terms$/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(from);
});

test("Back while a page change is held: its copy goes and Back's page shows; the page asked for never comes", async ({
  page,
}) => {
  // The privacy page is slow to come (and not fetched ahead).
  await page.route(/\/privacy\?_rsc=/, async (route) => {
    const sent = route.request().headers();
    if (sent["next-router-prefetch"] || sent["next-router-segment-prefetch"])
      return route.abort();
    await new Promise((done) => setTimeout(done, 3000));
    await route.continue().catch(() => {});
  });
  const from = await termsScrolledDown(page);
  await clickFooterLink(page, "/privacy");
  // Held: the page at its top under the copy, the privacy page asked for.
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(page.locator("[data-entrance-old] > *")).toHaveCount(1);
  // Its address comes with the page: Back leads to the page before (the home page).
  await page.goBack();
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(page.locator("[data-entrance-old] > *")).toHaveCount(0);
  expect(
    await page.evaluate(() => "pageHeld" in document.documentElement.dataset),
  ).toBe(false);
  await page.waitForTimeout(3500);
  await expect(page).toHaveURL(/:\d+\/$/);
  // Forward: the terms page, where it was left.
  await page.goForward();
  await expect(page).toHaveURL(/\/terms$/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(from);
});

test("A page change whose page has not come in 8 s is let go: the old page shows where it was; should the page come after all, it opens at its top", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "the same at every width; one is enough for a 12-second wait",
  );
  test.setTimeout(60_000);
  // The privacy page comes after 11 s (and is not fetched ahead).
  await page.route(/\/privacy\?_rsc=/, async (route) => {
    const sent = route.request().headers();
    if (sent["next-router-prefetch"] || sent["next-router-segment-prefetch"])
      return route.abort();
    await new Promise((done) => setTimeout(done, 11_000));
    await route.continue().catch(() => {});
  });
  const from = await termsScrolledDown(page);
  await clickFooterLink(page, "/privacy");
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(page.locator("[data-entrance-old] > *")).toHaveCount(1);
  // Let go: the copy goes, the terms page is where it was.
  await expect(page.locator("[data-entrance-old] > *")).toHaveCount(0, {
    timeout: 15_000,
  });
  expect(await page.evaluate(() => scrollY)).toBe(from);
  await expect(page).toHaveURL(/\/terms$/);
  // The privacy page comes after all: at its top.
  await expect(page).toHaveURL(/\/privacy$/, { timeout: 15_000 });
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await settledPage(page);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

/** Safari's engine, as on an iPhone or iPad (page-change.ts jumpsBlank: -webkit-touch-callout is theirs alone). */
const likeAnIPhone = (page: Page) =>
  page.addInitScript(() => {
    const supports = CSS.supports.bind(CSS);
    CSS.supports = ((a: string, b?: string) =>
      a === "-webkit-touch-callout"
        ? true
        : b === undefined
          ? supports(a)
          : supports(a, b)) as typeof CSS.supports;
  });

type Step = [
  path: string,
  y: number,
  copy: number,
  shadow: boolean,
  held: boolean,
  /** Where the content stands, its rise left out, against the header's bottom (0: right under it). */
  place: number,
  rising: boolean,
  position: string,
  room: string,
];

test("on an iPhone or iPad, from a page scrolled down: the page glides to its top under the old page's copy (a jump blanked what was on screen there for a few frames); the new page, asked for as it sets off, comes and rises while it glides, held right under the header; the header keeps its look; nothing left after; Back shows the old page where it was", async ({
  page,
}) => {
  await likeAnIPhone(page);
  const from = await termsScrolledDown(page);
  await page.evaluate(() => {
    const w = window as unknown as { steps: Step[]; stepsDone: boolean };
    w.steps = [];
    w.stepsDone = false;
    const t0 = performance.now();
    const look = () => {
      const root = document.documentElement;
      const content = document.querySelector<HTMLElement>(
        "[data-page-content]",
      )!;
      const c = getComputedStyle(content);
      const rise = parseFloat(c.translate.split(" ")[1] ?? "0") || 0;
      const header = document
        .querySelector("[data-site-header]")!
        .getBoundingClientRect().bottom;
      w.steps.push([
        location.pathname,
        Math.round(scrollY),
        document.querySelector("[data-entrance-old]")!.childElementCount,
        document
          .querySelector("[data-testid=site-header]")!
          .hasAttribute("data-scrolled"),
        "pageHeld" in root.dataset,
        Math.round(content.getBoundingClientRect().top - rise - header) || 0,
        "entranceRun" in root.dataset,
        c.position,
        content.parentElement!.style.getPropertyValue("--glide-room"),
      ]);
      if (performance.now() - t0 < 3000) requestAnimationFrame(look);
      else w.stepsDone = true;
    };
    document
      .querySelector<HTMLAnchorElement>('footer a[href="/privacy"]')!
      .click();
    look(); // in the click itself, after the page's own handlers
  });
  await expect(page).toHaveURL(/\/privacy$/);
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { stepsDone: boolean }).stepsDone,
      ),
    )
    .toBe(true);
  const steps = await page.evaluate(
    () => (window as unknown as { steps: Step[] }).steps,
  );
  const y = Math.round(from);
  // In the click itself: the copy on screen, the page where it was, the header as it was (scrolled: its shadow).
  expect(steps[0].slice(0, 5)).toEqual(["/terms", y, 1, true, true]);
  const top = steps.findIndex((s) => s[1] === 0);
  const changed = steps.findIndex((s) => s[0] === "/privacy");
  const rose = steps.findIndex((s) => s[6]);
  const over = steps.findIndex((s, i) => i > changed && !s[4]);
  expect(top).toBeGreaterThan(0);
  // The new page (fetched from the tap) comes while the page still glides, and starts rising before it is at its
  // top (it waited for the top before: about 0.3 s more on an iPhone, Bohoka 2026-12-15).
  expect(changed).toBeGreaterThan(0);
  expect(changed).toBeLessThan(top);
  expect(rose).toBeGreaterThan(changed);
  expect(rose).toBeLessThan(top);
  // A glide, not a jump: on its way up the page passes many places, never going down again.
  const way = steps.slice(0, top + 1).map((s) => s[1]);
  expect(
    new Set(way.filter((v) => v > 0 && v < y)).size,
  ).toBeGreaterThanOrEqual(3);
  way.slice(1).forEach((v, i) => expect(v).toBeLessThanOrEqual(way[i]));
  // Till the page is at its top: the copy on screen, the header's look kept (held); once the new page is in, it is
  // held right under the header (sticky), with room below the page, in every frame — it never moves with the glide.
  expect(over).toBeGreaterThanOrEqual(top);
  for (const s of steps.slice(0, over))
    expect(s.slice(2, 5)).toEqual([1, true, true]);
  for (const s of steps.slice(changed, over)) {
    expect(s[5]).toBe(0);
    expect(s[7]).toBe("sticky");
    expect(s[8]).toMatch(/^\d+px$/);
  }
  // Then let go where it shows (nothing moves), the room gone; the rise goes on to its end.
  for (const s of steps.slice(changed))
    expect(Math.abs(s[5])).toBeLessThanOrEqual(1);
  for (const s of steps.slice(over)) {
    expect(s[7]).not.toBe("sticky");
    expect(s[8]).toBe("");
  }
  // After: the new page at its top, the copy gone, the header's look the new page's, nothing held.
  expect(steps.at(-1)).toEqual([
    "/privacy",
    0,
    0,
    false,
    false,
    0,
    false,
    "static",
    "",
  ]);
  await page.goBack();
  await expect(page).toHaveURL(/\/terms$/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(from);
});

test("a pressed button never stays grown in the old page's copy: its click plays through, then it rests (Bohoka 2026-12-16)", async ({
  page,
  hasTouch,
}) => {
  test.skip(hasTouch, "hover needs a mouse");
  await page.goto("/cakes/the-lothian");
  await page.getByRole("textbox", { name: /Inscription/ }).fill("Hi");
  await page.getByRole("button", { name: /^Add to your order/ }).click();
  await expect(
    page.getByRole("heading", { name: "Added to your order" }),
  ).toBeVisible();
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running"),
  );
  const link = page
    .locator("[data-added-card]")
    .getByRole("link", { name: "Continue to date and delivery" });
  const box = (await link.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x - 200, y);
  await page.mouse.move(x, y, { steps: 5 });
  await page.waitForTimeout(500);
  // The copy's button, sampled every frame: [ms since the release, its scale].
  await page.evaluate(() => {
    const w = window as unknown as { __scales: [number, number][] };
    w.__scales = [];
    const t0 = performance.now();
    const tick = () => {
      const a = [...document.querySelectorAll("[inert] a")].find((el) =>
        el.textContent?.includes("Continue to date and delivery"),
      );
      if (a) {
        const m = getComputedStyle(a).transform;
        const k = m === "none" ? 1 : parseFloat(/matrix\(([^,]+)/.exec(m)![1]);
        w.__scales.push([performance.now() - t0, k]);
      }
      if (performance.now() - t0 < 3000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.mouse.down();
  await page.waitForTimeout(90);
  await page.mouse.up();
  await expect(page).toHaveURL(/\/order\/when$/);
  await page.waitForTimeout(1500);
  const scales = await page.evaluate(
    () => (window as unknown as { __scales: [number, number][] }).__scales,
  );
  expect(scales.length).toBeGreaterThan(0);
  // The release played on in the copy (it grew back past its pressed size) …
  expect(Math.max(...scales.map(([, k]) => k))).toBeGreaterThan(1.05);
  // … and it came back to rest well before the copy went: never left grown.
  const last = scales.at(-1)!;
  if (last[0] > 800) expect(last[1]).toBeLessThan(1.002);
  const late = scales.filter(([t]) => t > 800);
  for (const [, k] of late) expect(k).toBeLessThan(1.002);
});
