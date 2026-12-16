import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// The new bespoke enquiry, desktop first (Bohoka 2026-12-16), built at /bespoke/new till it can send (slice B8).
// B1: “Let's get started” (the pictures pop in round the page once it has opened) and the first step sliding in
// from the right with the step indicator.
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "desktop first");
});

const tiles = (page: Page) => page.locator("[data-intro-tile]");

test("Let's get started: words and button, then the pictures pop in round the page", async ({
  page,
}) => {
  await page.goto("/bespoke/new");
  await expect(
    page.getByRole("heading", { level: 1, name: "Let’s get started !" }),
  ).toBeVisible();
  await expect(
    page.getByText(/we will figure it out\s*step by step/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Start enquiry" }),
  ).toBeVisible();
  await expect(tiles(page)).toHaveCount(6);
  // Each one pops a little after the one before it: down the left side, then up the right side.
  const delays = await page.evaluate(async () => {
    const all = [
      ...document.querySelectorAll<HTMLElement>("[data-intro-tile]"),
    ];
    for (let i = 0; i < 200 && !all[5].getAnimations().length; i++)
      await new Promise((r) => requestAnimationFrame(r));
    return all.map((t) => {
      const a = t.getAnimations()[0];
      const timing = a?.effect?.getComputedTiming();
      return timing ? [Number(timing.delay), Number(timing.duration)] : null;
    });
  });
  expect(delays.every(Boolean)).toBe(true);
  const starts = delays.map((d) => d![0]);
  for (let i = 1; i < starts.length; i++)
    expect(starts[i]).toBeGreaterThan(starts[i - 1]);
  expect(starts[5] + delays[5]![1]).toBeLessThan(1000);
  // In the end every picture shows.
  await expect
    .poll(() =>
      tiles(page).evaluateAll((els) =>
        els.every(
          (t) =>
            getComputedStyle(t).opacity === "1" &&
            getComputedStyle(t.firstElementChild!).opacity === "1",
        ),
      ),
    )
    .toBe(true);
  expect(
    await page.locator('meta[name="robots"]').getAttribute("content"),
  ).toMatch(/noindex/);
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
});

test("Start enquiry: the first step slides in from the right with the step indicator", async ({
  page,
}) => {
  await page.goto("/bespoke/new");
  await page.getByRole("button", { name: "Start enquiry" }).click();
  const title = page.getByRole("heading", { level: 1, name: "The occasion." });
  await expect(title).toBeFocused();
  const slide = await page.evaluate(() => {
    const now = document.querySelector("[data-step] > :not([inert])")!;
    const a = now.getAnimations()[0];
    const kf =
      a?.effect instanceof KeyframeEffect ? a.effect.getKeyframes() : [];
    return {
      first: String(kf[0]?.transform ?? ""),
      ms: Number(a?.effect?.getComputedTiming().duration),
    };
  });
  expect(slide.first).toMatch(/^translateX\(\d+px\)$/);
  expect(slide.ms).toBeLessThan(1000);
  const steps = page.getByRole("navigation", { name: "Enquiry steps" });
  await expect(steps.getByRole("listitem")).toHaveCount(7);
  await expect(steps.locator('[aria-current="step"]')).toContainText(
    "Occasion",
  );
  // The intro goes once covered.
  await expect(page.getByRole("button", { name: "Start enquiry" })).toHaveCount(
    0,
  );
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
});

test("reduced motion: the pictures show at once and the step changes at once", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/bespoke/new");
  await expect(
    page.getByRole("button", { name: "Start enquiry" }),
  ).toBeVisible();
  // (once the page's code is ready: they show at once, with no pop)
  await expect
    .poll(() =>
      tiles(page).evaluateAll((els) =>
        els.every(
          (t) =>
            !t.getAnimations().length &&
            getComputedStyle(t.firstElementChild!).opacity === "1",
        ),
      ),
    )
    .toBe(true);
  await page.getByRole("button", { name: "Start enquiry" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "The occasion." }),
  ).toBeFocused();
  await expect(page.getByRole("button", { name: "Start enquiry" })).toHaveCount(
    0,
  );
  expect(
    await page.evaluate(
      () =>
        document.querySelector("[data-step]")!.getAnimations({ subtree: true })
          .length,
    ),
  ).toBe(0);
});

// B2: The occasion.
async function toOccasion(page: Page) {
  await page.goto("/bespoke/new");
  await page.getByRole("button", { name: "Start enquiry" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "The occasion." }),
  ).toBeFocused();
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running"),
  );
}

const cards = (page: Page) =>
  page.getByRole("group", { name: "The occasion." }).getByRole("button");

test("The occasion: four cards; pointing at one grows it, zooms its picture and plays its joke on the title", async ({
  page,
}) => {
  await toOccasion(page);
  await expect(cards(page)).toHaveText([
    "Wedding",
    "Kid’s party",
    "For adults",
    /^Something\s+else\.\.\.$/,
  ]);
  const title = page.getByRole("heading", { level: 1, name: "The occasion." });
  for (const [name, id] of [
    ["Wedding", "wedding"],
    ["Kid’s party", "kids"],
    ["For adults", "adults"],
    [/Something/, "else"],
  ] as const) {
    const card = cards(page).filter({ hasText: name });
    await card.hover();
    await expect(page.locator(`[data-hover="${id}"]`)).toHaveCount(1);
    // The card grows (ANIM-07) and its picture zooms 10 %.
    await expect
      .poll(() =>
        card.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a),
      )
      .toBeGreaterThan(1.05);
    await expect
      .poll(() =>
        card
          .locator("img")
          .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a),
      )
      .toBeCloseTo(1.1, 2);
    await page.mouse.move(5, 790);
    await expect(page.locator("[data-hover]")).toHaveCount(0);
  }
  // Each joke: Wedding's look with the bride, the party look, the moustache, the question mark.
  await cards(page).filter({ hasText: "Wedding" }).hover();
  await expect
    .poll(() =>
      title
        .locator("[class*=weddingLayer]")
        .evaluate((el) => getComputedStyle(el).opacity),
    )
    .toBe("1");
  await expect(title.locator("[class*=weddingLayer] svg")).toBeVisible();
  await cards(page).filter({ hasText: "For adults" }).hover();
  await expect
    .poll(() =>
      title
        .locator("[class*=base] svg")
        .evaluate((el) => getComputedStyle(el).opacity),
    )
    .toBe("1");
  await cards(page).filter({ hasText: "Something" }).hover();
  await expect
    .poll(() =>
      title
        .locator("[class*=qmark]")
        .evaluate((el) => getComputedStyle(el).opacity),
    )
    .toBe("1");
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
});

test("choosing an occasion: written into the indicator, the step leaves, the next one pops up", async ({
  page,
}) => {
  await toOccasion(page);
  await cards(page).filter({ hasText: "Something" }).click();
  const steps = page.getByRole("navigation", { name: "Enquiry steps" });
  await expect(steps.locator('li[data-state="done"]')).toContainText(
    "Just because ✦",
  );
  await expect(steps.locator('[aria-current="step"]')).toContainText(
    "When & how many",
  );
  const next = page.getByRole("heading", {
    level: 1,
    name: "For when and for how many?",
  });
  await expect(next).toBeFocused();
  await expect(cards(page)).toHaveCount(0);
  // (the next step's question marks wave on and on: wait for the rest)
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) =>
          a.playState !== "running" ||
          a.effect?.getComputedTiming().endTime === Infinity,
      ),
  );
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
});

test("the occasion by keyboard, and with reduced motion at once", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await toOccasion(page);
  await page.keyboard.press("Tab");
  await expect(cards(page).first()).toBeFocused();
  await expect(page.locator('[data-hover="wedding"]')).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { level: 1, name: "For when and for how many?" }),
  ).toBeFocused();
  await expect(
    page
      .getByRole("navigation", { name: "Enquiry steps" })
      .locator('li[data-state="done"]'),
  ).toContainText("Wedding");
  expect(
    await page.evaluate(
      () =>
        document
          .querySelector("[data-step]")!
          .getAnimations({ subtree: true })
          .filter((a) => a.playState === "running").length,
    ),
  ).toBe(0);
});

async function toWhen(page: Page) {
  await toOccasion(page);
  await cards(page).filter({ hasText: "Something" }).click();
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "For when and for how many?",
    }),
  ).toBeFocused();
}

const sentence = (page: Page) =>
  page.getByRole("button", {
    name: "For how many people on which day. Fill it in.",
  });

test("When and how many: the sentence button waves its question marks; a second later the hint and its arrow come", async ({
  page,
}) => {
  await toWhen(page);
  const arrived = Date.now();
  await expect(
    page.getByText(
      "you can tell an aproximate data if you’re not sure in something",
    ),
  ).toBeVisible();
  await expect(sentence(page)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "let’s talk about your idea" }),
  ).toBeVisible();

  // The six question marks wave in reading order: the same 5 % grow, each a little later than the one before.
  const waves = await sentence(page).evaluate((el) =>
    el
      .getAnimations({ subtree: true })
      .filter((a) => /wave/.test((a as CSSAnimation).animationName))
      .map((a) => ({
        delay: Number(a.effect!.getTiming().delay),
        x: (a.effect as KeyframeEffect).target!.getBoundingClientRect().x,
      })),
  );
  expect(waves).toHaveLength(6);
  const byX = [...waves].sort((a, b) => a.x - b.x).map((w) => w.delay);
  expect(byX).toEqual([...byX].sort((a, b) => a - b));
  expect(new Set(byX).size).toBe(6);

  // The hint waits till the parts have popped up, then a second more.
  const step = page.locator("[data-body='2'] > div");
  await expect(step).not.toHaveAttribute("data-hint");
  await expect(step).toHaveAttribute("data-hint", "true", { timeout: 4000 });
  expect(Date.now() - arrived).toBeGreaterThan(1000);
  // The arrow has drawn itself (its window and the arrow inside are back at rest), and the words wobble now and then.
  await expect
    .poll(() =>
      step
        .locator("[class*=arrowClip]")
        .evaluate((el) => [
          getComputedStyle(el).transform,
          getComputedStyle(el.querySelector("svg")!).transform,
        ]),
    )
    .toEqual(["none", "none"]);
  const hintAnimations = await step
    .locator("[class*=hintWords]")
    .evaluate((el) =>
      el.getAnimations().map((a) => (a as CSSAnimation).animationName),
    );
  expect(hintAnimations.join()).toMatch(/wobble/);

  // The sentence is one button: it grows as every button does (ANIM-07).
  await sentence(page).hover();
  await expect
    .poll(() =>
      sentence(page).evaluate(
        (el) => new DOMMatrix(getComputedStyle(el).transform).a,
      ),
    )
    .toBeGreaterThan(1.05);
  await page.mouse.move(5, 790);

  const axe = await new AxeBuilder({ page })
    .include("[data-body='2']")
    .analyze();
  expect(axe.violations).toEqual([]);
});

test("When and how many with reduced motion: the hint and arrow are simply there, nothing moves", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await toWhen(page);
  const step = page.locator("[data-body='2'] > div");
  await expect(step).toHaveAttribute("data-hint", "true", { timeout: 500 });
  expect(
    await step.evaluate(
      (el) =>
        el
          .getAnimations({ subtree: true })
          .filter((a) => a.playState === "running").length,
    ),
  ).toBe(0);
  expect(
    await step
      .locator("[class*=arrowClip]")
      .evaluate((el) => getComputedStyle(el).transform),
  ).toBe("none");
});
