import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { INITIAL_SETTINGS as S } from "../src/lib/settings";

// Slice 2.1: Home hero (UI-06, ANIM-10) and the fixed sections (§4.1).
// The e2e server runs with BBL_HERO_PLACEHOLDERS=1, so the hero has the three development slides.

/** The slider is hydrated and its timer runs. */
const live = (page: Page) =>
  expect(page.locator("[data-hero-slider]")).toHaveAttribute(
    "data-autoplay",
    "",
  );

const slides = (page: Page) =>
  page.locator("[data-hero-slider] [aria-roledescription='slide']");
const activeIndex = (page: Page) =>
  slides(page).evaluateAll((els) =>
    els.findIndex((el) => el.getAttribute("data-state") === "active"),
  );

test("the hero has three grey placeholder slides, with dashes and no pause button; the heading is read out only", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("hero")).toHaveCount(1);
  await expect(slides(page)).toHaveCount(3);
  await expect(
    page.getByRole("button", { name: "Slide 1 of 3" }),
  ).toHaveAttribute("aria-current", "true");
  // No pause button (Bohoka 2026-12-16): the dashes are the hero's only buttons.
  await expect(page.getByTestId("hero").getByRole("button")).toHaveCount(3);
  await expect(page.getByRole("button", { name: /Pause|Play/ })).toHaveCount(0);
  // Bohoka 2026-12-16: only the grey placeholder, nothing of the designed hero (photo, words, buttons).
  const hero = page.getByTestId("hero");
  await expect(hero.locator("img, picture")).toHaveCount(0);
  await expect(hero.getByRole("link")).toHaveCount(0);
  await expect(
    hero.getByRole("heading", { level: 1, name: "Baked by Linda" }),
  ).toHaveClass(/visually-hidden/);
  const backgrounds = await hero
    .locator("[class*=frame]")
    .evaluateAll((els) =>
      els.map((el) => getComputedStyle(el).backgroundColor),
    );
  // Each its own grey, so a slide change shows (Bohoka 2026-12-16).
  expect(backgrounds).toEqual([
    "rgb(217, 217, 217)",
    "rgb(198, 198, 198)",
    "rgb(232, 232, 232)",
  ]);
});

test("?hero=live shows the designed hero alone: no dashes, no timer", async ({
  page,
}) => {
  await page.goto("/?hero=live");
  await expect(page.getByTestId("hero")).toHaveCount(1);
  await expect(page.getByTestId("hero")).toHaveAttribute("data-slides", "1");
  await expect(page.getByRole("button", { name: /Slide \d of/ })).toHaveCount(
    0,
  );
  await expect(page.getByTestId("hero").getByRole("button")).toHaveCount(0);
});

test("advances every 6 s and loops 1 → 2 → 3 → 1", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  await expect(page.getByTestId("hero")).toHaveCount(1);
  await page.mouse.move(0, 0);
  await expect(page.locator("[data-hero-slider]")).toHaveAttribute(
    "data-autoplay",
    "",
  );
  // Freeze the page clock just ahead, so only runFor moves time (no drift while the machine is busy). The margin
  // covers the round trip to the page: a point already past cannot be paused at.
  await page.clock.pauseAt(
    new Date((await page.evaluate(() => Date.now())) + 1000),
  );
  // How long slide 1 already ran before the pause is unknown, so first wait for it to move on: that sets the beat.
  await expect
    .poll(
      async () => {
        await page.clock.runFor(250);
        return activeIndex(page);
      },
      { timeout: 30_000 },
    )
    .toBe(1);
  await page.clock.runFor(500); // let the crossfade finish
  let previous = 1;
  for (const expected of [2, 0]) {
    // Not after only 4 s …
    await page.clock.runFor(4000);
    expect(await activeIndex(page)).toBe(previous);
    // … and then it moves on at 6 s (small steps, so a timer set a moment late still counts).
    await expect
      .poll(async () => {
        await page.clock.runFor(250);
        return activeIndex(page);
      })
      .toBe(expected);
    await page.clock.runFor(500);
    previous = expected;
  }
});

test("pauses while the mouse is on a control and with keyboard focus inside", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "mouse hover is a desktop case");
  await page.clock.install();
  await page.goto("/");
  await expect(page.getByTestId("hero")).toHaveCount(1);
  await live(page);
  // The mouse on the slide itself does not pause it (Bohoka 2026-12-11, 1A) …
  const box = (await page.locator("[data-hero-slider]").boundingBox())!;
  await page.mouse.move(box.x + box.width - 40, box.y + 40);
  expect(
    await page.evaluate(
      ([x, y]) => !!document.elementFromPoint(x, y)?.closest("a, button"),
      [box.x + box.width - 40, box.y + 40],
    ),
  ).toBe(false);
  await live(page);
  // … a dash does.
  await page.getByRole("button", { name: "Slide 2 of 3" }).hover();
  await expect(page.locator("[data-hero-slider]")).not.toHaveAttribute(
    "data-autoplay",
  );
  await page.clock.runFor(13000);
  expect(await activeIndex(page)).toBe(0);

  await page.mouse.move(0, 0);
  await page.getByRole("button", { name: "Slide 1 of 3" }).focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab"); // keyboard focus on the dashes
  await page.clock.runFor(13000);
  expect(await activeIndex(page)).toBe(0);
});

test("with reduced motion the hero never advances", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await page.goto("/");
  await expect(page.getByTestId("hero")).toHaveCount(1);
  await page.mouse.move(0, 0);
  await page.clock.runFor(20000);
  expect(await activeIndex(page)).toBe(0);
  // A dash still changes the slide, at once.
  await page.getByRole("button", { name: "Slide 3 of 3" }).click();
  await expect.poll(() => activeIndex(page)).toBe(2);
});

test("crossfade: the incoming slide fades in above the outgoing one (0 / 0.409 / 0.802 / 0.96 / 1)", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("hero")).toHaveCount(1);
  await page.getByRole("button", { name: "Slide 2 of 3" }).click();
  const samples = await page.evaluate(() => {
    const all = [
      ...document.querySelectorAll<HTMLElement>(
        "[data-hero-slider] [aria-roledescription='slide']",
      ),
    ];
    const incoming = all.find((el) => el.dataset.state === "active")!;
    const outgoing = all.find((el) => el.dataset.state === "leaving")!;
    const fade = incoming.getAnimations()[0];
    fade.pause();
    const out: number[] = [];
    for (const t of [0, 100, 200, 300, 399.999]) {
      fade.currentTime = t;
      out.push(Number(getComputedStyle(incoming).opacity));
    }
    return {
      out,
      above:
        Number(getComputedStyle(incoming).zIndex) >
        Number(getComputedStyle(outgoing).zIndex),
      outgoingOpacity: Number(getComputedStyle(outgoing).opacity),
      duration: fade.effect?.getTiming().duration,
    };
  });
  expect(samples.duration).toBe(400);
  expect(samples.above).toBe(true);
  expect(samples.outgoingOpacity).toBe(1);
  [0, 0.409, 0.802, 0.96, 1].forEach((v, i) =>
    expect(samples.out[i]).toBeCloseTo(v, 2),
  );
});

test("swipe changes the slide on touch screens", async ({ page }, info) => {
  test.skip(info.project.name === "desktop", "swipe is phone and tablet");
  await page.goto("/");
  await expect(page.getByTestId("hero")).toHaveCount(1);
  await live(page);
  const box = (await page
    .locator("[data-hero-slider] > div")
    .first()
    .boundingBox())!;
  const y = box.y + box.height / 2;
  const swipe = async (from: number, to: number) => {
    await page.evaluate(
      ([x0, x1, yy]) => {
        const stage = document.querySelector("[data-hero-slider] > div")!;
        const ev = (type: string, x: number) =>
          stage.dispatchEvent(
            new PointerEvent(type, {
              pointerType: "touch",
              pointerId: 7,
              clientX: x,
              clientY: yy,
              bubbles: true,
            }),
          );
        ev("pointerdown", x0);
        ev("pointerup", x1);
      },
      [from, to, y],
    );
  };
  await swipe(box.x + box.width * 0.8, box.x + box.width * 0.2);
  await expect.poll(() => activeIndex(page)).toBe(1);
  await swipe(box.x + box.width * 0.2, box.x + box.width * 0.8);
  await expect.poll(() => activeIndex(page)).toBe(0);
});

test("fixed sections: town from Settings, the cake slot, the social band with Instagram and Facebook", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("hero")).toHaveCount(1);
  await expect(
    page.getByRole("heading", { name: "We got you." }),
  ).toBeVisible();
  await expect(page.locator("[data-slot='fast changing cakes']")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Local, home baked." }),
  ).toBeVisible();
  await expect(
    page.getByText(`based in ${S.town}, West Lothian`),
  ).toBeVisible();
  const band = page.locator("section[aria-labelledby='social-media']");
  await expect(band.getByRole("link")).toHaveCount(2);
  const ig = band.getByRole("link", { name: /Instagram/ });
  await expect(ig).toHaveAttribute("href", S.instagram.url);
  await expect(ig).toHaveAttribute("target", "_blank");
  const fb = band.getByRole("link", { name: /Facebook/ });
  await expect(fb).toHaveAttribute("href", S.facebook.url);
  await expect(fb).toHaveAttribute("target", "_blank");
});

test("no horizontal scroll and no axe violations", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("hero")).toHaveCount(1);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
});

test("phone hero: 402 × 600 at 402", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "phone layout");
  await page.goto("/?hero=live");
  await expect(page.getByTestId("hero")).toHaveCount(1);
  const box = (await page.locator("[class*=frame]").first().boundingBox())!;
  expect(box.width).toBeCloseTo(402, 0);
  expect(box.height).toBeCloseTo(600, 0);
});

test("tablet portrait: the hero is as tall as it is wide (Bohoka 2026-10-30)", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "tablet", "tablet portrait");
  for (const [width, height] of [
    [768, 1024],
    [820, 1180],
    [1024, 1366],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/?hero=live");
    await expect(page.getByTestId("hero")).toHaveCount(1);
    const box = (await page.locator("[class*=frame]").first().boundingBox())!;
    expect(Math.abs(box.width - box.height), `${width}px`).toBeLessThan(1.5);
  }
  // Landscape keeps the wide hero (desktop × 0.8): 20% taller than the drawn 524 (Bohoka 2026-12-16).
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.goto("/?hero=live");
  await expect(page.getByTestId("hero")).toHaveCount(1);
  const wide = (await page.locator("[class*=frame]").first().boundingBox())!;
  expect(wide.width / wide.height).toBeCloseTo(1280 / 628.8, 1);
});

test("desktop hero: 20% taller (628.8 at 1280), the dashes centred under it (Bohoka 2026-12-16)", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "desktop layout");
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByTestId("hero")).toHaveCount(1);
    const frame = (await page.locator("[class*=frame]").first().boundingBox())!;
    if (width === 1280) expect(frame.height).toBeCloseTo(628.8, 0);
    expect(frame.width, `${width}px`).toBeCloseTo(width, 0);
    // The dashes' middle is the slide's middle; they sit 8 below it.
    const dashes = (await page
      .getByRole("button", { name: "Slide 1 of 3" })
      .locator("xpath=..")
      .boundingBox())!;
    expect(
      Math.abs(dashes.x + dashes.width / 2 - (frame.x + frame.width / 2)),
      `${width}px`,
    ).toBeLessThan(1);
    expect(dashes.y - (frame.y + frame.height)).toBeGreaterThan(7);
    expect(dashes.y - (frame.y + frame.height)).toBeLessThan(14);
  }
});

test("the big Home titles stay on one line on iPad widths", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "tablet", "tablet widths");
  for (const [width, height] of [
    [768, 1024],
    [820, 1180],
    [1024, 1366],
    [1180, 820],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.getByTestId("hero")).toHaveCount(1);
    for (const name of ["We got you.", "Local, home baked."]) {
      const h = page.getByRole("heading", { name });
      const lines = await h.evaluate((el) => {
        const cs = getComputedStyle(el);
        const lh =
          cs.lineHeight === "normal"
            ? parseFloat(cs.fontSize) * 1.25
            : parseFloat(cs.lineHeight);
        return Math.round(el.getBoundingClientRect().height / lh);
      });
      expect(lines, `${name} at ${width}px`).toBe(1);
    }
  }
});

// Slice 2.3: the cake row and “Special idea?” (§4.1).
test("cake row: the first ten visible designs in Linda's order (Bohoka 2026-10-31), the card opens the cake page", async ({
  page,
}, testInfo) => {
  await page.goto("/?hero=live");
  await expect(page.getByTestId("hero")).toHaveCount(1);
  const cards = page.locator("[data-cake-card]");
  await expect(cards).toHaveCount(10);
  await expect(cards.locator("h3")).toHaveText([
    "The Lothian",
    "Bramble & Cream",
    "Wee Beastie",
    "Sugar Peony",
    "Confetti Drum",
    "Almond & Rose",
    "The Forth",
    "Buttercream Bloom",
    "Cocoa & Sea Salt",
    "Tartan Ribbon",
  ]);
  const first = cards.first();
  await expect(first).toContainText("Two tiers");
  await expect(first).toContainText("Serves 24");
  await expect(first).toContainText("From £185");
  await expect(
    page.getByRole("link", { name: "View the whole collection" }),
  ).toHaveAttribute("href", "/cakes");
  // No View at any width: the whole card is the link (Bohoka 2026-12-10); a tap or a click anywhere on it opens the cake.
  await expect(first.getByRole("link")).toHaveCount(1);
  await expect(first.getByRole("link")).toHaveAccessibleName("The Lothian");
  await first.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const desc = (await first.locator("p").first().boundingBox())!;
  if (testInfo.project.name === "phone") {
    await page.touchscreen.tap(
      desc.x + desc.width / 2,
      desc.y + desc.height / 2,
    );
  } else {
    // Tablet and desktop: a square picture; a cursor grows the card 5 % (ANIM-07, half a button's growth).
    const pic = (await first.locator("[data-media]").boundingBox())!;
    expect(Math.abs(pic.width - pic.height)).toBeLessThan(1);
    await page.mouse.move(desc.x + desc.width / 2, desc.y + desc.height / 2);
    // Up to 5 %: less where the scrolling row would cut the grown card off (Bohoka 2026-12-11).
    await expect
      .poll(() =>
        first.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a),
      )
      .toBeGreaterThan(1.03);
    await page.waitForTimeout(400);
    const grown = await first.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const t = el.closest("ul")!.getBoundingClientRect();
      return {
        scale: new DOMMatrix(getComputedStyle(el).transform).a,
        inside: r.top >= t.top - 0.5 && r.bottom <= t.bottom + 0.5,
      };
    });
    expect(grown.scale).toBeLessThanOrEqual(1.0501);
    expect(grown.inside).toBe(true);
    await page.mouse.down();
    await page.mouse.up();
  }
  await expect(page).toHaveURL(/\/cakes\/the-lothian$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "The Lothian" }),
  ).toBeVisible();
});

test("cake row: desktop arrows stop at the ends; phone and tablet swipe without arrows", async ({
  page,
}, info) => {
  await page.goto("/?hero=live");
  await expect(page.getByTestId("hero")).toHaveCount(1);
  const prev = page.getByRole("button", { name: "Previous cakes" });
  const next = page.getByRole("button", { name: "Next cakes" });
  if (info.project.name !== "desktop") {
    await expect(prev).toBeHidden();
    await expect(next).toBeHidden();
    const scrolls = await page
      .getByRole("list", { name: "Cakes" })
      .evaluate(
        (el) =>
          el.scrollWidth > el.clientWidth &&
          getComputedStyle(el).scrollSnapType.includes("x"),
      );
    expect(scrolls).toBe(true);
    return;
  }
  await expect(prev).toHaveAttribute("aria-disabled", "true");
  for (
    let i = 0;
    i < 9 && (await next.getAttribute("aria-disabled")) !== "true";
    i++
  ) {
    await next.click();
    await page.waitForTimeout(600);
  }
  await expect(next).toHaveAttribute("aria-disabled", "true");
  await expect(prev).not.toHaveAttribute("aria-disabled", "true");
});

test("‹ › turning usable or not is animated: the button fades, its chevron settles in or shrinks (Bohoka 2026-12-16); instant with reduced motion", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "the arrows are for a mouse");
  await page.goto("/?hero=live");
  const prev = page.getByRole("button", { name: "Previous cakes" });
  const next = page.getByRole("button", { name: "Next cakes" });
  await expect(prev).toHaveAttribute("aria-disabled", "true");
  const look = (b: typeof prev) =>
    b.evaluate((el) => ({
      opacity: getComputedStyle(el).opacity,
      scale: getComputedStyle(el.querySelector("svg")!).scale,
    }));
  expect(await look(prev)).toEqual({ opacity: "0.4", scale: "0.8" });
  await next.click();
  await expect(prev).not.toHaveAttribute("aria-disabled", "true");
  // On its way: neither faint nor full yet, the chevron still growing.
  const mid = await look(prev);
  expect(Number(mid.opacity)).toBeLessThan(1);
  expect(Number(mid.opacity)).toBeGreaterThan(0.4);
  const transitions = await prev.evaluate((el) =>
    el
      .getAnimations({ subtree: true })
      .map((a) => (a as CSSTransition).transitionProperty)
      .sort(),
  );
  expect(transitions).toEqual(["opacity", "scale"]);
  await expect.poll(() => look(prev)).toEqual({ opacity: "1", scale: "none" });
  // Reduced motion: the change is instant.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?hero=live");
  await next.click();
  await expect(prev).not.toHaveAttribute("aria-disabled", "true");
  expect(await look(prev)).toEqual({ opacity: "1", scale: "none" });
});

test("Special idea: four squares and the gallery link (the seed gallery has showing photos; empty: unit test)", async ({
  page,
}) => {
  await page.goto("/?hero=live");
  await expect(page.getByTestId("hero")).toHaveCount(1);
  const section = page.locator("section[aria-labelledby='special-idea']");
  await expect(
    section.getByRole("heading", { name: "Special idea?" }),
  ).toBeVisible();
  await expect(section.locator("li")).toHaveCount(4);
  await expect(
    section.getByRole("link", { name: /previous works gallery/ }),
  ).toHaveAttribute("href", "/gallery");
  await expect(
    section.getByRole("link", { name: "Start enquiry" }),
  ).toHaveAttribute("href", "/bespoke");
  // Squares are not links.
  await expect(section.locator("li a")).toHaveCount(0);
});

test("cake row: the slider indicator follows the row, a dash moves it (Bohoka 2026-10-31)", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?hero=live");
  await expect(page.getByTestId("hero")).toHaveCount(1);
  const row = page.getByRole("list", { name: "Cakes" });
  await row.scrollIntoViewIfNeeded();
  const dash = (n: number) =>
    page.getByRole("button", {
      name: new RegExp(`^Cakes, position ${n} of \\d+$`),
    });
  await expect(dash(1)).toHaveAttribute("aria-current", "true");
  const before = await row.evaluate((el) => el.scrollLeft);
  await dash(2).click();
  await expect(dash(2)).toHaveAttribute("aria-current", "true");
  expect(await row.evaluate((el) => el.scrollLeft)).toBeGreaterThan(before);
  expect(
    await page
      .locator("[aria-label^='Cakes, position']:not([data-state='hidden'])")
      .count(),
  ).toBeLessThanOrEqual(5);
});

test("the dashes are centred under the hero on every screen (Bohoka 2026-12-16)", async ({
  page,
}, info) => {
  const sizes: [number, number][] =
    info.project.name === "phone"
      ? [
          [402, 902],
          [360, 780],
        ]
      : info.project.name === "tablet"
        ? [
            [1024, 1366],
            [768, 1024],
            [1180, 820],
          ]
        : [[1280, 800]];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await live(page);
    const frame = (await page.locator("[class*=frame]").first().boundingBox())!;
    const dashes = (await page
      .getByRole("button", { name: "Slide 1 of 3" })
      .locator("xpath=..")
      .boundingBox())!;
    expect(
      Math.abs(dashes.x + dashes.width / 2 - (frame.x + frame.width / 2)),
      `${width}px`,
    ).toBeLessThan(1);
  }
});

test("Home's ‹ › beside the dashes have the newer look: white, no edge, a soft shadow, as on the cake page (Bohoka 2026-12-16)", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "the arrows are for a mouse");
  await page.goto("/");
  for (const name of ["Next cakes", "Next review"]) {
    const arrow = page.getByRole("button", { name });
    await arrow.scrollIntoViewIfNeeded();
    const look = await arrow.evaluate((el) => {
      const s = getComputedStyle(el);
      return {
        edge: s.borderTopColor,
        fill: s.backgroundColor,
        shadow: s.boxShadow,
        blur: s.backdropFilter,
      };
    });
    expect(look.edge, name).toBe("rgba(0, 0, 0, 0)");
    expect(look.fill, name).toBe("rgb(255, 255, 255)");
    expect(look.shadow, name).not.toBe("none");
    expect(look.blur, name).toBe("none");
  }
});
