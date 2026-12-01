import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { connect } from "../src/db/client";
import { googleConnection } from "../src/db/schema";
import { signIn } from "./admin-helpers";

// Slice 9.6a: Google reviews (§9.12, Decided 2026-10-22) — read-only: the counts and score, where they come from,
// every review with text newest first, Reply / Report on Google, Check now (once a minute). Slice 9.6b: Connect
// Google against the simulated Google — cancel, two businesses and the choice, Disconnect, one business.
// The tests share one connection: one after the other.
test.describe.configure({ mode: "serial" });

// Not connected at the start, whatever an earlier run left.
test.beforeAll(async () => {
  const { db, close } = connect();
  try {
    await db.delete(googleConnection);
  } finally {
    await close();
  }
});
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

test("Connect Google: cancel; two businesses → choose; Disconnect; one business → its reviews at once", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "one connection for the site: one viewport",
  );
  test.setTimeout(90_000);
  await signIn(page, "Linda");
  await page.goto("/admin/testimonials");

  // A state that does not match is refused.
  await page.goto("/api/google/callback?code=sim-code-1&state=wrong");
  await expect(
    page.getByText(
      "Google could not be connected — nothing changed. Please try again.",
    ),
  ).toBeVisible();

  // Cancel on Google's page.
  await page.getByRole("link", { name: "Connect Google" }).click();
  await expect(
    page.getByRole("heading", { name: "Simulated Google" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Cancel" }).click();
  await expect(
    page.getByText(
      "Google was not connected — you cancelled on Google's page.",
    ),
  ).toBeVisible();

  // Two businesses: choose one.
  await page.getByRole("link", { name: "Connect Google" }).click();
  await page
    .getByRole("link", { name: "Allow (an account with two businesses)" })
    .click();
  const choose = page.getByRole("group", {
    name: /Which business's reviews should the site show\?/,
  });
  await expect(choose).toBeVisible();
  await choose
    .getByRole("radio", { name: /Baked by Linda — workshops/ })
    .check();
  await page.getByRole("button", { name: "Use this business" }).click();
  await expect(
    page.getByText(
      /Connected as linda@bakedbylinda\.co\.uk \(Baked by Linda — workshops\)/,
    ),
  ).toBeVisible();
  await expect(
    page.getByText(/^These come straight from your Google Business Profile/),
  ).toBeVisible();
  await expect(page.getByText(/last checked today, \d\d:\d\d/)).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);

  // Disconnect.
  await page.getByRole("button", { name: "Disconnect" }).click();
  const dialog = page.getByRole("dialog", { name: "Disconnect Google?" });
  await dialog.getByRole("button", { name: "Disconnect" }).click();
  await expect(
    page.getByText(
      "Disconnected — Google no longer shares your reviews with the site.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Connect Google" }),
  ).toBeVisible();

  // One business: connected and fetched at once.
  await page.getByRole("link", { name: "Connect Google" }).click();
  await page
    .getByRole("link", { name: "Allow (an account with one business)" })
    .click();
  await expect(page).toHaveURL(/google=synced/);
  await expect(
    page.getByText(
      /Connected as linda@bakedbylinda\.co\.uk \(Baked by Linda\)/,
    ),
  ).toBeVisible();

  // Put it back: not connected.
  await page.getByRole("button", { name: "Disconnect" }).click();
  await page
    .getByRole("dialog", { name: "Disconnect Google?" })
    .getByRole("button", { name: "Disconnect" })
    .click();
  await expect(
    page.getByRole("link", { name: "Connect Google" }),
  ).toBeVisible();
});
