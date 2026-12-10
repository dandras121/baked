import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// The cake card (§4.1, §4.2). Slice 3.4 built the card video opening in place (ANIM-11); Bohoka removed it on
// 2026-12-10 and then took the card video out of the whole system („képek lesznek”): every card shows the cake's
// main photo, or the drawn placeholder until photos arrive.
const card = (page: Page, name: string) =>
  page
    .locator("[data-cake-card]")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });

test("no card has a corner button, a video or a video still; the picture is the main photo or the placeholder", async ({
  page,
}) => {
  const media: string[] = [];
  page.on("request", (r) => {
    if (/\.(mp4|webm|mov)(\?|$)/.test(r.url())) media.push(r.url());
  });
  await page.goto("/cakes?shown=24");
  await expect(page.locator("[data-cake-card] button")).toHaveCount(0);
  await expect(page.locator("[data-cake-card] video")).toHaveCount(0);
  await expect(page.locator("[data-cake-card] img[src*=still]")).toHaveCount(0);
  // The Lothian has sample photos: its first is the card's picture, filling it.
  const photo = card(page, "The Lothian").locator("[data-media] img");
  await expect(photo).toHaveAttribute("src", /sample-1/);
  const p = (await photo.boundingBox())!;
  const pic = (await card(page, "The Lothian")
    .locator("[data-media]")
    .boundingBox())!;
  expect(Math.abs(p.height - pic.height)).toBeLessThan(1.5);
  // Wee Beastie has none: the placeholder colour, no picture.
  await expect(
    card(page, "Wee Beastie").locator("[data-media] img"),
  ).toHaveCount(0);
  await card(page, "The Lothian").scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  expect(media).toEqual([]);
});

test("the Home row cards have no corner button either", async ({ page }) => {
  await page.goto("/?hero=live");
  const first = page.locator("[data-cake-card]").first();
  await first.scrollIntoViewIfNeeded();
  await expect(first.locator("button")).toHaveCount(0);
  await expect(first.locator("video")).toHaveCount(0);
});

test("axe: no violations on the cards", async ({ page }) => {
  await page.goto("/cakes");
  expect(
    (await new AxeBuilder({ page }).include("[aria-label=Designs]").analyze())
      .violations,
  ).toEqual([]);
});
