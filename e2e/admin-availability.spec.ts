import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signIn } from "./admin-helpers";

// Slice 9.3a: Availability (§9.11) — HOW MANY, HOW SOON, the calendar (this month and 12 ahead) with words on every
// day, the legend, a day's orders and Close this day / Open this day. Slice 9.3b: Change, Close a day / a range.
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

test("Change: errors in words next to the field, Cancel, Save (the same values, so other tests keep theirs)", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "Settings are shared: one viewport",
  );
  await signIn(page, "Linda");
  await page.goto("/admin/availability");
  const many = page.getByRole("region", { name: "How many" });
  const value = await many.locator("p").first().innerText();
  await many.getByRole("button", { name: "Change how many" }).click();
  const daily = many.getByLabel("Cakes a day");
  const weekly = many.getByLabel("Cakes a week");
  await expect(daily).toBeFocused();
  const [d, w] = [await daily.inputValue(), await weekly.inputValue()];
  await daily.fill("21");
  await weekly.fill("1");
  await many.getByRole("button", { name: "Save" }).click();
  await expect(many.getByText("1 to 20 cakes a day.")).toBeVisible();
  await daily.fill(d);
  await many.getByRole("button", { name: "Save" }).click();
  await expect(many.getByText("At least as many as in a day.")).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);
  await many.getByRole("button", { name: "Cancel" }).click();
  await expect(many.getByText(value)).toBeVisible();
  await expect(
    many.getByRole("button", { name: "Change how many" }),
  ).toBeFocused();

  await many.getByRole("button", { name: "Change how many" }).click();
  await many.getByLabel("Cakes a week").fill(w);
  await many.getByRole("button", { name: "Save" }).click();
  await expect(many.getByText(value)).toBeVisible();

  const soon = page.getByRole("region", { name: "How soon" });
  await soon.getByRole("button", { name: "Change how soon" }).click();
  const days = soon.getByLabel("Ready-made, in days");
  const keep = await days.inputValue();
  await days.fill("2");
  await soon.getByLabel("Bespoke, in weeks").fill("27");
  await soon.getByRole("button", { name: "Save" }).click();
  await expect(soon.getByText("3 to 60 days.")).toBeVisible();
  await expect(soon.getByText("1 to 26 weeks.")).toBeVisible();
  await soon.getByRole("button", { name: "Cancel" }).click();
  await expect(
    soon.getByText(`${keep} days ready-made`, { exact: false }),
  ).toBeVisible();
});

const RANGE: Record<string, string> = {
  phone: "08",
  tablet: "09",
  desktop: "10",
};

test("Close a range closes each day with the note; Open the range opens them all", async ({
  page,
}, info) => {
  await signIn(page, "Linda");
  await page.goto("/admin/availability");
  // Far ahead, a different month per viewport: the 10th to the 12th.
  const y = new Date().getFullYear();
  const month = RANGE[info.project.name];
  const from = `${y + 1}-${month}-10`;
  const to = `${y + 1}-${month}-12`;
  await page.getByRole("button", { name: "Close a range" }).click();
  const dialog = page.getByRole("dialog", { name: "Close a range" });
  await expect(dialog.getByLabel("First day")).toHaveValue("");
  await dialog.getByLabel("First day").fill(to);
  await dialog.getByLabel("Last day").fill(from);
  await dialog.getByRole("button", { name: "Close these days" }).click();
  await expect(
    dialog.getByText("Choose the first day or a later one."),
  ).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);
  await dialog.getByLabel("First day").fill(from);
  await dialog.getByLabel("Last day").fill(to);
  await dialog.getByLabel("Note (optional)").fill("holiday");
  await dialog.getByRole("button", { name: "Close these days" }).click();
  await expect(dialog).toBeHidden();

  const next = page.getByRole("button", { name: "Next month" });
  const heading = page.locator("#cal-month");
  const want = new Date(`${from}T12:00:00Z`).toLocaleString("en-GB", {
    month: "long",
    year: "numeric",
  });
  while ((await heading.innerText()) !== want) await next.click();
  for (const d of [10, 11, 12])
    await expect(
      page.getByRole("button", {
        name: new RegExp(`^\\w+ ${d} \\w+( \\d{4})?: closed by you`),
      }),
    ).toBeVisible();
  await page
    .getByRole("button", { name: /^\w+ 11 \w+( \d{4})?: closed by you/ })
    .click();
  const day = page.getByRole("dialog");
  await expect(day.getByText("Note: holiday")).toBeVisible();
  await day
    .getByRole("button", { name: /^Open \w+ 10 \w+ – \w+ 12 \w+$/ })
    .click();
  await expect(day).toBeHidden();
  for (const d of [10, 11, 12])
    await expect(
      page.getByRole("button", {
        name: new RegExp(`^\\w+ ${d} \\w+( \\d{4})?: closed`),
      }),
    ).toHaveCount(0);
});
