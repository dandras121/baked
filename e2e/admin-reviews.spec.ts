import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signIn } from "./admin-helpers";

// Slice 9.6a: Google reviews (§9.12, Decided 2026-10-22) — read-only: the counts and score, where they come from,
// every review with text newest first, Reply / Report on Google, Check now (once a minute).
test("the screen: counts, the source, the list, the Google links", async ({
  page,
}) => {
  await signIn(page, "Linda");
  await page.goto("/admin/testimonials");
  await expect(
    page.getByRole("heading", { level: 1, name: "Google reviews" }),
  ).toBeVisible();
  await expect(
    page.getByText(
      /\d+ with text show on the home page · (★ \d\.\d · )?(last checked|not checked yet)/,
    ),
  ).toBeVisible();
  await expect(
    page.getByText(/^Sample reviews for development and previews\./),
  ).toBeVisible();
  const replies = page.getByRole("link", { name: /^Reply on Google to / });
  expect(await replies.count()).toBeGreaterThan(0);
  await expect(replies.first()).toHaveAttribute(
    "href",
    "https://business.google.com/reviews",
  );
  await expect(replies.first()).toHaveAttribute("target", "_blank");
  await expect(
    page.getByRole("link", { name: /^Report a review on Google →/ }),
  ).toBeVisible();
  // Nothing can be edited: no fields, no hide or delete.
  await expect(page.getByRole("textbox")).toHaveCount(0);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);
});

test("Check now syncs and says when; again within a minute it waits", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "Check now is once a minute for everyone: one viewport",
  );
  await signIn(page, "Linda");
  await page.goto("/admin/testimonials");
  const check = page.getByRole("button", { name: "Check now" });
  await check.click();
  // Either it ran now, or another run did within the minute.
  await expect(
    page
      .getByText(/last checked today, \d\d:\d\d/)
      .or(page.getByText("Checked a moment ago — try again in a minute.")),
  ).toBeVisible();
  await check.click();
  await expect(
    page.getByText("Checked a moment ago — try again in a minute."),
  ).toBeVisible();
});
