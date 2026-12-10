import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { ALL_IDS, GROUPS } from "../src/app/dev/checklist/items";

// Slice 10.4b: Bohoka's motion and accessibility checklist, ticked on his phone (ticks in this browser only).
const total = ALL_IDS.length;

test("every ANIMATIONS §9 group is there; a tick survives a reload; only-open hides it; Pipák törlése clears", async ({
  page,
}, testInfo) => {
  await page.goto("/dev/checklist");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Mozgás és akadálymentesség — ellenőrzőlista",
  );
  await expect(page.locator("main")).toHaveAttribute("lang", "hu");
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(
    GROUPS.length,
  );
  await expect(page.getByRole("checkbox")).toHaveCount(total + 1);
  await expect(page.getByText(`0 / ${total}`)).toBeVisible();
  // Every ANIM from 04 to 25 has at least one line, but ANIM-11: the card video was removed (Bohoka 2026-12-10).
  const text = await page.locator("main").innerText();
  for (let n = 4; n <= 25; n++)
    if (n === 11) expect(text).not.toContain("ANIM-11");
    else expect(text).toContain(`ANIM-${String(n).padStart(2, "0")}`);

  await page.screenshot({
    path: `.shots/10.4b/checklist-${testInfo.project.name}.png`,
  });

  const first = page.getByRole("checkbox", { name: /tiszta fehér/ });
  await first.check();
  await expect(page.getByText(`1 / ${total}`)).toBeVisible();
  await page.reload();
  await expect(first).toBeChecked();
  await expect(page.getByText(`1 / ${total}`)).toBeVisible();

  await page.getByRole("checkbox", { name: "Csak a még nem pipáltak" }).check();
  await expect(first).toHaveCount(0);
  await page
    .getByRole("checkbox", { name: "Csak a még nem pipáltak" })
    .uncheck();

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Pipák törlése" }).click();
  await expect(page.getByText(`0 / ${total}`)).toBeVisible();
  await page.reload();
  await expect(first).not.toBeChecked();
});

test("axe: no violations; no sideways scroll", async ({ page }) => {
  await page.goto("/dev/checklist");
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBeLessThanOrEqual(1);
});
