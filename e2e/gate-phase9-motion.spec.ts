import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./admin-helpers";

// Phase 9 gate (ANIMATIONS §9, ANIM-07 / ANIM-05; Decided D10): nothing moves in the admin
// beyond focus and hover colours, and Linda's own content on the public site follows ANIM-07.

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "desktop", "one size is enough");
});

const scale = (page: Page, sel: string) =>
  page
    .locator(sel)
    .first()
    .evaluate((el) => getComputedStyle(el).transform);

test("ANIM-07: no admin screen of phase 9 scales a button or a field", async ({
  page,
}) => {
  await signIn(page, "Gatenine", "owner");
  for (const path of [
    "/admin/cakes",
    "/admin/cakes/new",
    "/admin/availability",
    "/admin/content",
    "/admin/gallery",
    "/admin/testimonials",
    "/admin/emails",
    "/admin/settings",
    "/admin/team",
    "/admin/enquiries",
    "/admin/complaints",
  ]) {
    await page.goto(path);
    await expect(page.locator("h1").first()).toBeVisible();
    const button = page
      .locator("button:visible, a[data-pressable]:visible")
      .last();
    await button.hover();
    await page.waitForTimeout(300);
    expect(
      await button.evaluate((el) => getComputedStyle(el).transform),
      path,
    ).toBe("none");
    const field = page.locator(
      "input[type=text]:visible, input:not([type]):visible, textarea:visible",
    );
    if (await field.count()) {
      await field.first().hover();
      await page.waitForTimeout(300);
      expect(
        await scale(
          page,
          "input[type=text]:visible, input:not([type]):visible, textarea:visible",
        ),
        path,
      ).toBe("none");
    }
  }
});

test("ANIM-07: a link inside a legal page Linda edits only changes colour", async ({
  page,
}) => {
  await page.goto("/privacy");
  const link = page.locator("main p a[href]").first();
  await link.hover();
  await page.waitForTimeout(300);
  expect(await link.evaluate((el) => getComputedStyle(el).transform)).toBe(
    "none",
  );
});
