import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./admin-helpers";

// Slice 9.5a: the admin Gallery (§9.18) — the counts, ON HOME (four picks, drag or arrow keys), ALL PHOTOS (⠿), the
// star with its notices, Show 20 more. Everything it changes, it puts back.
const axe = async (page: Page) =>
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);

test("the Gallery screen: counts, ON HOME, ALL PHOTOS, Show 20 more", async ({
  page,
}) => {
  await signIn(page, "Linda");
  await page.goto("/admin/gallery");
  await expect(
    page.getByRole("heading", { level: 1, name: "Gallery" }),
  ).toBeVisible();
  await expect(
    page.getByText(/^\d+ photos? · \d+ showing · \d+ on Home$/),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "On Home" })).toBeVisible();
  const rows = page.locator("ol").last().locator("> li");
  const total = Number(
    (await page.getByText(/^\d+ photos?/).innerText()).split(" ")[0],
  );
  if (total > 20) {
    await expect(rows).toHaveCount(20);
    await expect(page.getByText(`20 of ${total} shown`)).toBeVisible();
    await page.getByRole("button", { name: "Show 20 more" }).click();
    await expect(rows).toHaveCount(Math.min(40, total));
  }
  await axe(page);
});

test("the star up to four, the Home-is-full notice, ON HOME order by keyboard — then put back", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "the gallery is shared: one viewport",
  );
  test.setTimeout(90_000);
  await signIn(page, "Linda");
  await page.goto("/admin/gallery");
  const stars = page.getByRole("button", { name: /: on Home$/ });
  const onHome = () => page.locator("[data-pick]");
  const added: string[] = [];
  // Showing photos only (a hidden one says “Show it on the site first.”).
  const rows = page.locator("ol").last().locator("> li");
  for (let i = 0; (await onHome().count()) < 4 && i < 20; i++) {
    const row = rows.nth(i);
    if (!(await row.getByText("Showing", { exact: true }).count())) continue;
    const star = row.getByRole("button", { name: /: on Home$/ });
    if ((await star.getAttribute("aria-pressed")) === "true") continue;
    await star.click();
    await expect(star).toHaveAttribute("aria-pressed", "true");
    added.push((await star.getAttribute("aria-label"))!);
  }
  await expect(onHome()).toHaveCount(4);
  await expect(page.getByText(/· 4 on Home$/)).toBeVisible();

  // A fifth star: the notice, nothing changes.
  const fifth = stars.and(page.locator('[aria-pressed="false"]')).first();
  await fifth.click();
  await expect(
    page.getByText("Four photos can be on Home — take one off first."),
  ).toBeVisible();
  await expect(fifth).toHaveAttribute("aria-pressed", "false");
  await axe(page);

  // Move the first pick to second place with the keyboard, then back.
  const firstHandle = onHome().first().getByRole("button");
  const name = (await firstHandle.getAttribute("aria-label"))!.replace(
    / — 1 of 4 on Home$/,
    "",
  );
  await firstHandle.focus();
  await page.keyboard.press("ArrowRight");
  await expect(onHome().nth(1).getByRole("button")).toHaveAccessibleName(
    `${name} — 2 of 4 on Home`,
  );
  await expect(onHome().nth(1).getByRole("button")).toBeFocused();
  await expect(
    page.getByRole("status").filter({ hasText: "Moved to 2 of 4." }),
  ).toHaveCount(1);
  await page.reload();
  await expect(onHome().nth(1).getByRole("button")).toHaveAccessibleName(
    `${name} — 2 of 4 on Home`,
  );
  await onHome().nth(1).getByRole("button").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(onHome().first().getByRole("button")).toHaveAccessibleName(
    `${name} — 1 of 4 on Home`,
  );

  // ALL PHOTOS: the first photo one down with the keyboard (saved), then back.
  const captions = () =>
    rows.locator("li > span > span:first-child").allInnerTexts();
  const before = await captions();
  const first = rows.first().getByRole("button", { name: /^Move / });
  await first.focus();
  await page.keyboard.press("ArrowDown");
  await expect
    .poll(captions)
    .toEqual([before[1], before[0], ...before.slice(2)]);
  await expect(
    page.getByRole("status").filter({ hasText: "Order saved." }),
  ).toHaveCount(1);
  await page.reload();
  await expect
    .poll(captions)
    .toEqual([before[1], before[0], ...before.slice(2)]);
  await rows
    .nth(1)
    .getByRole("button", { name: /^Move / })
    .focus();
  await page.keyboard.press("ArrowUp");
  await expect.poll(captions).toEqual(before);
  await page.waitForTimeout(800);
  await page.reload();
  await expect.poll(captions).toEqual(before);

  // Off again: the notice goes, the photos this test added leave Home.
  for (const label of added) {
    const star = page.getByRole("button", { name: label, exact: true });
    await star.click();
    await expect(star).toHaveAttribute("aria-pressed", "false");
  }
  await expect(
    page.getByText("Four photos can be on Home — take one off first."),
  ).toHaveCount(added.length ? 0 : 1);
});
