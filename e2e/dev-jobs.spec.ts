import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Slice 10.1 (§12): the jobs page runs any job on demand and shows its last run; the scheduler's address refuses
// anyone without the secret.

test("/dev/jobs lists every job; Run now runs one and shows its result; the tick runs what is due", async ({
  page,
}, info) => {
  await page.goto("/dev/jobs");
  await expect(page.getByRole("heading", { name: "Jobs" })).toBeVisible();
  for (const job of [
    "daily-list",
    "on-the-day",
    "two-days-before",
    "year-later",
    "thank-you",
    "google-reviews",
    "reconcile",
    "close-dead-links",
    "idle-drafts",
  ])
    await expect(page.locator(`tr[data-job="${job}"]`)).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);
  await page.screenshot({
    path: `.shots/10.1/dev-jobs-${info.project.name}.png`,
    fullPage: true,
  });
  test.skip(info.project.name !== "desktop", "runs shared jobs once");

  await page.getByRole("button", { name: "Run idle-drafts now" }).click();
  await expect(page.getByRole("status")).toHaveText(/^idle-drafts ran: \d+\.$/);
  await expect(page.locator('tr[data-job="idle-drafts"] td').nth(2)).toHaveText(
    /^\d+ · finished /,
  );

  await page.getByRole("button", { name: "Run the tick now" }).click();
  await expect(page.getByRole("status")).toHaveText(
    /^The tick ran \d+ job\(s\)\.$/,
  );
});

test("the scheduler's address refuses a call without the secret", async ({
  request,
}, info) => {
  test.skip(info.project.name !== "desktop", "one size is enough");
  const r = await request.get("/api/jobs/tick");
  expect(r.status()).toBe(401);
  const wrong = await request.get("/api/jobs/tick", {
    headers: { authorization: "Bearer not-the-secret" },
  });
  expect(wrong.status()).toBe(401);
});
