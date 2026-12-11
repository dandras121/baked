import { expect, test, type Page } from "@playwright/test";

// Slice 1.3: ANIM-04 — the header mascot slides in on the first page load of a visit (A§7A).

const mark = (page: Page) => page.locator(".logo-mark");
const animations = (page: Page) =>
  mark(page).evaluate((el) => el.getAnimations().length);

/** The mascot's transform at one moment of its slide (the 150 ms delay included). */
const transformAt = (page: Page, ms: number) =>
  mark(page).evaluate((el, t) => {
    const a = el.getAnimations()[0];
    a.pause();
    a.currentTime = t;
    return getComputedStyle(el).transform;
  }, ms);

/**
 * Holds the slide where it starts, so a slow page load cannot let the 0.6 s slide finish (and the intro class go)
 * before the test reads it. The tests then set the time they look at.
 */
const holdIntro = (page: Page) =>
  page.addInitScript(() => {
    document.addEventListener(
      "animationstart",
      (e) => {
        if (!e.animationName.startsWith("bbl-mascot-in")) return;
        for (const a of document.getAnimations())
          if ((a as CSSAnimation).animationName?.startsWith("bbl-mascot-in"))
            a.pause();
      },
      true,
    );
  });

/** matrix(a, b, c, d, e, f) → rotation in degrees and the translate part. */
function parse(matrix: string) {
  const [a, b, , , e, f] = /matrix\(([^)]+)\)/
    .exec(matrix)![1]
    .split(",")
    .map(Number);
  return { deg: (Math.atan2(b, a) * 180) / Math.PI, x: e, y: f };
}

test("A§7A first load: the mascot slides along the sampled curve (150 ms delay, 450 ms)", async ({
  page,
}, testInfo) => {
  await holdIntro(page);
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/mascot-intro/);
  const timing = await mark(page).evaluate((el) => {
    const t = el.getAnimations()[0].effect!.getComputedTiming();
    return [t.delay, t.duration, t.fill];
  });
  expect(timing).toEqual([150, 450, "both"]);
  expect(
    await mark(page).evaluate(
      (el) => getComputedStyle(el).animationTimingFunction,
    ),
  ).toBe("cubic-bezier(0.5, 1, 0.89, 1)");
  // transform-origin: 50% 100% (the bottom centre of the box).
  const [ox, oy, w, h] = await mark(page).evaluate((el) => {
    const o = getComputedStyle(el).transformOrigin.split(" ").map(parseFloat);
    return [
      o[0],
      o[1],
      // The computed size, not offsetWidth/Height: those round (121.5 → 122 on the phone).
      parseFloat(getComputedStyle(el).width),
      parseFloat(getComputedStyle(el).height),
    ];
  });
  expect(ox).toBeCloseTo(w / 2, 0);
  expect(oy).toBeCloseTo(h, 0);

  // The tablet has the 77 px desktop bar since Bohoka 2026-10-31.
  const desktop = testInfo.project.name !== "phone";
  // Rows of the A§7A table: [t, phone x, y, tablet / desktop x, y, rotate].
  const rows: [number, number, number, number, number, number][] = [
    // Phone: the desktop values × 82.5/77 (the bar 150 % of the drawn 55, Bohoka 2026-12-10).
    [0, -47.14, 136.07, -44, 127, 25],
    [90, -30.17, 87.09, -28.16, 81.28, 21.4],
    [180, -16.97, 48.99, -15.84, 45.72, 18.6],
    [270, -7.54, 21.77, -7.04, 20.32, 16.6],
    [360, -1.89, 5.44, -1.76, 5.08, 15.4],
    [450, 0, 0, 0, 0, 15],
  ];
  for (const [t, mx, my, dx, dy, deg] of rows) {
    const m = parse(await transformAt(page, 150 + t));
    // The computed matrix is translate(x, y) rotate(r); the bottom-centre origin is applied when drawn.
    expect(m.deg, `${t} ms rotate`).toBeCloseTo(deg, 0);
    expect(m.x, `${t} ms x`).toBeCloseTo(desktop ? dx : mx, 0);
    expect(m.y, `${t} ms y`).toBeCloseTo(desktop ? dy : my, 0);
  }
});

test("A§7A during the 150 ms delay the mascot is hidden behind the bar (never over the page)", async ({
  page,
}) => {
  await holdIntro(page);
  await page.goto("/");
  const hidden = await mark(page).evaluate((el) => {
    const a = el.getAnimations()[0];
    a.pause();
    a.currentTime = 0;
    const r = el.getBoundingClientRect();
    const bar = el.closest("[class*='bar']")!.getBoundingClientRect();
    return r.top >= bar.bottom - 25; // only the hearts' tips may reach into the bar
  });
  expect(hidden).toBe(true);
});

test("A§7A it waits until the page has loaded, then plays once (Bohoka 2026-12-11)", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __m: Record<string, number> };
    w.__m = {};
    addEventListener("load", () => (w.__m.load = performance.now()));
    document.addEventListener("animationstart", (e) => {
      if (e.animationName.startsWith("bbl-mascot-in"))
        w.__m.start = performance.now();
    });
  });
  await page.goto("/", { waitUntil: "commit" });
  // Before the page has loaded: the slide waits, held at its hidden start.
  await expect(page.locator("html")).toHaveClass(/mascot-intro/);
  const held = await mark(page).evaluate((el) =>
    el.getAnimations().map((a) => [a.playState, a.currentTime]),
  );
  if (
    !(await page.evaluate(() =>
      document.documentElement.classList.contains("mascot-go"),
    ))
  )
    expect(held).toEqual([["paused", 0]]);
  await expect(page.locator("html")).not.toHaveClass(/mascot-intro/, {
    timeout: 6000,
  });
  const m = await page.evaluate(
    () => (window as unknown as { __m: Record<string, number> }).__m,
  );
  // animationstart fires when the 150 ms delay ends; the slide was let go only after the load event.
  expect(m.start - 150).toBeGreaterThanOrEqual(m.load);
});

test("A§7A a tab opened in the background waits until it is looked at (Bohoka 2026-12-11)", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let state = "hidden";
    Object.defineProperty(document, "visibilityState", { get: () => state });
    (window as unknown as { show: () => void }).show = () => {
      state = "visible";
      document.dispatchEvent(new Event("visibilitychange"));
    };
  });
  await page.goto("/");
  // Past the 4 s limit: still held, as nobody has seen the page yet.
  await page.waitForTimeout(4500);
  await expect(page.locator("html")).not.toHaveClass(/mascot-go/);
  expect(
    await mark(page).evaluate((el) =>
      el.getAnimations().map((a) => [a.playState, a.currentTime]),
    ),
  ).toEqual([["paused", 0]]);
  await page.evaluate(() => (window as unknown as { show: () => void }).show());
  await expect(page.locator("html")).toHaveClass(/mascot-go/);
  await expect(page.locator("html")).not.toHaveClass(/mascot-intro/, {
    timeout: 3000,
  });
});

test("A§7A it plays once per visit: not on the next page, not after a reload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/mascot-intro/);
  await expect(page.locator("html")).not.toHaveClass(/mascot-intro/, {
    timeout: 6000,
  });
  await page.goto("/gallery");
  expect(await animations(page)).toBe(0);
  await page.reload();
  expect(await animations(page)).toBe(0);
  await expect(page.locator("html")).not.toHaveClass(/mascot-intro/);
});

test("A§7A a new tab (a new visit) plays it again", async ({
  browser,
}, testInfo) => {
  const options = testInfo.project.use;
  for (let i = 0; i < 2; i++) {
    const ctx = await browser.newContext({
      viewport: options.viewport,
      hasTouch: options.hasTouch,
    });
    const page = await ctx.newPage();
    await page.goto(new URL("/faq", testInfo.project.use.baseURL).href);
    await expect(page.locator("html")).toHaveClass(/mascot-intro/);
    await ctx.close();
  }
});

test("A§7A after the slide the mascot sits exactly in its designed place", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await expect(page.locator("html")).not.toHaveClass(/mascot-intro/, {
    timeout: 6000,
  });
  const after = await mark(page).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return [r.left, r.top, r.width, r.height].map(
      (v) => Math.round(v * 10) / 10,
    );
  });
  // The rotated box of the Figma headers: desktop 1421:9315 (−33, −26.9, 129.76 × 136.44 at 1280),
  // the tablet the same (77 px bar, Bohoka 2026-10-31); the phone the composition scaled to its 82.5 px bar.
  if (testInfo.project.name !== "phone") {
    expect(after[0]).toBeCloseTo(-33, 0);
    expect(after[1]).toBeCloseTo(-26.9, 0);
    expect(after[2]).toBeCloseTo(129.76, 0);
    expect(after[3]).toBeCloseTo(136.44, 0);
  } else {
    // Phone: the desktop composition × 82.5/77 (Bohoka 2026-12-10).
    expect(after[0]).toBeCloseTo(-35.36, 0);
    expect(after[1]).toBeCloseTo(-28.82, 0);
    expect(after[2]).toBeCloseTo(139.03, 0);
    expect(after[3]).toBeCloseTo(146.19, 0);
  }
});

test("A§1.4 reduced motion: the mascot is simply in place", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  expect(await animations(page)).toBe(0);
  expect(
    await mark(page).evaluate((el) => getComputedStyle(el).transform),
  ).toMatch(/^matrix\(0\.96592/);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("A§7A nothing animates; the mascot is in place", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).not.toHaveClass(/mascot-intro/);
    await expect(mark(page)).toBeVisible();
  });
});
