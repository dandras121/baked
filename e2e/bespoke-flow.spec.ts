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
  expect(
    await tiles(page).evaluateAll((els) =>
      els.every(
        (t) =>
          !t.getAnimations().length &&
          getComputedStyle(t.firstElementChild!).opacity === "1",
      ),
    ),
  ).toBe(true);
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
