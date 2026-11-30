import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signIn } from "./admin-helpers";

// Slice 9.4b: a legal page's editor (§9.12) — the text in the small format (headings, lists, bold, links, business
// details), Save makes a new revision dated today; the page on the site follows.
// Both tests save the same pages: one after the other.
test.describe.configure({ mode: "serial" });
const tag = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

test("every page opens in the editor and saves back unchanged", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "one viewport is enough");
  test.setTimeout(120_000);
  await signIn(page, "Linda");
  for (const name of [
    "Terms and conditions",
    "Privacy policy",
    "Cookie policy",
    "Delivery & collection",
    "Cancellations & refunds",
    "Accessibility statement",
    "Allergen information",
    "Complaints procedure",
  ]) {
    await page.goto("/admin/content");
    await page.getByRole("link", { name: `Edit ${name}` }).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: "The page" }).locator("h2").first(),
    ).toBeVisible();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(
      page.getByText(`Nothing had changed — ${name} was not saved again.`),
    ).toBeVisible();
  }
});

test("the editor: headings, lists and bold; the introduction saved is on the site, then put back", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "the pages are shared: one viewport",
  );
  test.setTimeout(90_000);
  await signIn(page, "Linda");
  await page.goto("/admin/content/legal/accessibility");
  await expect(
    page.getByText(/^Updated \d+ \w+ \d{4} · \d+ versions? kept$/),
  ).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);

  // The formats, tried at the end of the text (not saved).
  const body = page.getByRole("textbox", { name: "The page" });
  await body.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Zz sub");
  await page.getByRole("button", { name: "Subheading" }).click();
  await expect(body.locator("h3", { hasText: "Zz sub" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Subheading" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  const numbered = page.getByRole("button", { name: "Numbered list" });
  await numbered.click();
  await expect(numbered).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.type("Zz first");
  await expect(body.locator("ol li", { hasText: "Zz first" })).toBeVisible();
  await page.keyboard.type(" strong");
  for (let i = 0; i < "strong".length; i++)
    await page.keyboard.press("Shift+ArrowLeft");
  const bold = page.getByRole("button", { name: "Bold" });
  await bold.click();
  await expect(bold).toHaveAttribute("aria-pressed", "true");
  await expect(
    body.locator("ol li strong", { hasText: "strong" }),
  ).toBeVisible();

  // Leaving with changes asks first.
  await page.getByRole("link", { name: "‹ Back to content" }).click();
  const leave = page.getByRole("dialog", { name: "Leave without saving?" });
  await expect(leave).toBeVisible();
  await leave.getByRole("button", { name: "Leave" }).click();
  await expect(page).toHaveURL(/\/admin\/content$/);

  // The introduction: a word added, saved, on the site; then taken away again.
  await page.goto("/admin/content/legal/accessibility");
  const intro = page.getByRole("textbox", { name: "Introduction" });
  await intro.click();
  await page.keyboard.press("Control+End");
  const extra = ` Zz${tag}`;
  await page.keyboard.type(extra);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByText(
      /^Saved — Accessibility statement now says “updated \d+ \w+ \d{4}”\.$/,
    ),
  ).toBeVisible();
  await page.goto("/accessibility");
  await expect(page.getByText(`Zz${tag}`)).toBeVisible();

  await page.goto("/admin/content/legal/accessibility");
  await page.getByRole("textbox", { name: "Introduction" }).click();
  await page.keyboard.press("Control+End");
  for (let i = 0; i < extra.length; i++) await page.keyboard.press("Backspace");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByText(/^Saved — Accessibility statement/),
  ).toBeVisible();
  await page.goto("/accessibility");
  await expect(page.getByText(`Zz${tag}`)).toHaveCount(0);
});
