import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signIn } from "./admin-helpers";

// Slice 9.3a: Availability (§9.11) — HOW MANY, HOW SOON, the calendar (this month and 12 ahead) with words on every
// day, the legend, a day's orders and Close this day / Open this day.
const AHEAD: Record<string, number> = { phone: 5, tablet: 6, desktop: 7 };

test("the calendar: words on every day, 12 months ahead, close and open a day", async ({
  page,
}, info) => {
  await signIn(page, "Linda");
  await page.goto("/admin/availability");
  await expect(
    page.getByRole("heading", { level: 1, name: "Availability" }),
  ).toBeVisible();
  await expect(
    page.getByText(/· \d+ of \d+ (slots )?left this week/),
  ).toBeVisible();
  await expect(page.getByText(/^\d+ cakes? a day · \d+ a week$/)).toBeVisible();
  await expect(
    page.getByText(/^\d+ days ready-made · \d+–\d+ weeks bespoke$/),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "What the colours mean" }),
  ).toBeVisible();

  const prev = page.getByRole("button", { name: "Previous month" });
  const next = page.getByRole("button", { name: "Next month" });
  await expect(prev).toBeDisabled();
  for (let i = 0; i < AHEAD[info.project.name]; i++) await next.click();
  await expect(prev).toBeEnabled();

  // Mid-month, far ahead: free unless another test booked it. Its name says its state in words.
  const day = page.getByRole("button", { name: /^\w+ 15 \w+( \d{4})?: / });
  const before = await day.getAttribute("aria-label");
  expect(before).toMatch(/: (free|\d+ of \d+ booked)/);
  await day.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading")).toHaveText(before!.split(":")[0]);
  await expect(
    dialog.getByText(/No orders on this day\.|BBL-/).first(),
  ).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);
  await dialog.getByRole("button", { name: "Close this day" }).click();
  await expect(dialog).toBeHidden();
  await expect(day).toHaveAttribute("aria-label", /: closed by you/);
  await expect(day).toHaveAttribute("data-kind", "closed");

  // Open this day again.
  await day.click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Open this day" })
    .click();
  await expect(day).toHaveAttribute("aria-label", before!);

  // Twelve months ahead at most.
  while (await next.isEnabled()) await next.click();
  await expect(prev).toBeEnabled();
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);
});

test("past days are greyed and offer no Close this day; today has its ring", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "one viewport is enough");
  await signIn(page, "Linda");
  await page.goto("/admin/availability");
  const today = page.locator("[data-today]");
  await expect(today).toHaveCount(1);
  const past = page.locator('[data-kind="past"]').first();
  if (await past.count()) {
    await past.click();
    await expect(
      page.getByRole("dialog").getByRole("button", { name: "Close this day" }),
    ).toHaveCount(0);
  }
});
