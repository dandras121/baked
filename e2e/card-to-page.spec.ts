import { expect, test, type Page } from "@playwright/test";

// The cake page opens out of the cake card (Bohoka 2026-12-11; src/motion/card-to-page.ts): a copy of the page's
// main picture starts exactly over the card's picture and grows into its place, under 1 s; reduced motion: none.

type Made = { keyframes: Keyframe[]; duration: number; w: number; h: number };

async function watchCopy(page: Page) {
  await page.addInitScript(() => {
    const made: unknown[] = [];
    (window as unknown as { made: unknown[] }).made = made;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      const el = this as HTMLElement;
      if (el.dataset?.cardMorph !== undefined)
        made.push({
          keyframes: args[0],
          duration: (args[1] as KeyframeAnimationOptions).duration,
          w: el.offsetWidth,
          h: el.offsetHeight,
        });
      return animate.apply(this, args);
    };
  });
}

const made = (page: Page) =>
  page.evaluate(() => (window as unknown as { made: Made[] }).made);

async function openFromCard(page: Page) {
  await page.goto("/cakes");
  const card = page.locator("[data-cake-card]").first();
  await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const picture = (await card.locator("[data-media]").boundingBox())!;
  await card.getByRole("link").click();
  await expect(page).toHaveURL(/\/cakes\/the-lothian$/);
  return picture;
}

test("the card's picture grows into the cake page's picture: it starts exactly over the card, ends in place, under 1 s", async ({
  page,
}) => {
  await watchCopy(page);
  const card = await openFromCard(page);
  await expect.poll(async () => (await made(page)).length).toBe(1);
  const [m] = await made(page);
  expect(m.duration).toBeLessThan(1000);
  // Where the copy starts: its visible part (translate + scale × the crop) lies on the card's picture.
  const first = m.keyframes[0] as { transform: string; clipPath: string };
  const [tx, ty, s] = first.transform.match(/-?[\d.]+/g)!.map(Number);
  const [iy, ix] = first.clipPath.match(/[\d.]+/g)!.map(Number);
  expect(tx + s * ix).toBeCloseTo(card.x, 0);
  expect(ty + s * iy).toBeCloseTo(card.y, 0);
  expect(s * (m.w - 2 * ix)).toBeCloseTo(card.width, 0);
  expect(s * (m.h - 2 * iy)).toBeCloseTo(card.height, 0);
  // Where it ends: the page's picture, full size and uncropped.
  const last = m.keyframes[1] as { transform: string; clipPath: string };
  expect(last.transform).toMatch(/scale\(1\)$/);
  expect(last.clipPath).toMatch(/^inset\(0px 0px/);
  // Afterwards only the real picture is left, fully shown, and the page is clear.
  await expect(page.locator("[data-card-morph]")).toHaveCount(0);
  const media = page.getByRole("region", { name: /Photos and videos of/ });
  expect(
    await media.evaluate((el) =>
      [...el.querySelectorAll<HTMLElement>("[data-item], [data-slide]")].map(
        (x) => x.style.opacity,
      ),
    ),
  ).not.toContain("0");
  expect(
    await page.locator("main").evaluate((el) => getComputedStyle(el).opacity),
  ).toBe("1");
});

test("reduced motion: the cake page simply appears", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await watchCopy(page);
  await openFromCard(page);
  await page.waitForTimeout(300);
  expect(await made(page)).toEqual([]);
  await expect(page.locator("[data-card-morph]")).toHaveCount(0);
});

test("opened any other way (address, the back link): no motion", async ({
  page,
}) => {
  await watchCopy(page);
  await page.goto("/cakes/the-lothian");
  await page.waitForTimeout(300);
  expect(await made(page)).toEqual([]);
});
