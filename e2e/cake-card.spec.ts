import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// The cake card (§4.1, §4.2). Slice 3.4 built the card video opening in place (ANIM-11); Bohoka removed it on
// 2026-12-10: the card has no corner button and never plays the video. A card with a card video shows its still
// first frame in the closed crop. The seed gives the synthetic test clip to The Lothian, Bramble & Cream, Sugar
// Peony, Almond & Rose and Midnight Berry.
const card = (page: Page, name: string) =>
  page
    .locator("[data-cake-card]")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });

test("no card has a corner button or a video; a card video shows its still, a card without one its photo", async ({
  page,
}) => {
  const media: string[] = [];
  page.on("request", (r) => {
    if (/\.(mp4|webm|mov)(\?|$)/.test(r.url())) media.push(r.url());
  });
  await page.goto("/cakes?shown=24");
  await expect(page.locator("[data-cake-card] button")).toHaveCount(0);
  await expect(page.locator("[data-cake-card] video")).toHaveCount(0);
  await expect(page.locator("[data-cake-card] [aria-expanded]")).toHaveCount(0);
  const still = card(page, "The Lothian").locator("[data-frame] img");
  await expect(still).toHaveAttribute("src", /still/);
  await expect(card(page, "Wee Beastie").locator("[data-frame]")).toHaveCount(
    0,
  );
  // The still fills the picture in the closed crop: its bottom edge is the picture's bottom edge.
  const frame = (await card(page, "The Lothian")
    .locator("[data-frame]")
    .boundingBox())!;
  const pic = (await card(page, "The Lothian")
    .locator("[data-media]")
    .boundingBox())!;
  expect(Math.abs(frame.y + frame.height - (pic.y + pic.height))).toBeLessThan(
    1.5,
  );
  // The video files are never fetched.
  await card(page, "The Lothian").scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  expect(media).toEqual([]);
});

test("the Home row cards have no corner button either", async ({ page }) => {
  await page.goto("/?hero=live");
  const first = page.locator("[data-cake-card]").first();
  await first.scrollIntoViewIfNeeded();
  await expect(first.locator("button")).toHaveCount(0);
  await expect(first.locator("[data-frame] img")).toHaveAttribute(
    "src",
    /still/,
  );
});

test("axe: no violations on the cards", async ({ page }) => {
  await page.goto("/cakes");
  expect(
    (await new AxeBuilder({ page }).include("[aria-label=Designs]").analyze())
      .violations,
  ).toEqual([]);
});
