import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { signIn } from "./admin-helpers";

// Slice 9.5a: the admin Gallery (§9.18) — the counts, ON HOME (four picks, drag or arrow keys), ALL PHOTOS (⠿), the
// star with its notices, Show 20 more. Slice 9.5b: Add photos and Edit photo. Everything it changes, it puts back.
// The tests change the same gallery: one after the other.
test.describe.configure({ mode: "serial" });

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
  const fifth = rows
    .filter({ has: page.getByText("Showing", { exact: true }) })
    .getByRole("button", { name: /: on Home$/ })
    .and(page.locator('[aria-pressed="false"]'))
    .first();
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

const tag = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const caption = `Zz test cake ${tag}`;

test("Add photos → Edit photo → Save → on the gallery page → Delete", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "the gallery is shared: one viewport",
  );
  test.setTimeout(120_000);
  await signIn(page, "Linda");
  await page.goto("/admin/gallery");
  await expect(page.getByText("Choose a photo to edit.")).toBeVisible();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Add photos" }).click();
  await (
    await chooser
  ).setFiles({
    name: "cake.jpg",
    mimeType: "image/jpeg",
    buffer: await sharp({
      create: { width: 1800, height: 1800, channels: 3, background: "#c8e8b4" },
    })
      .jpeg()
      .toBuffer(),
  });
  await expect(
    page.getByText(
      "1 photo added — hidden until you give it a caption and show it.",
    ),
  ).toBeVisible({ timeout: 30_000 });
  const panel = page.getByRole("region", { name: "Edit photo" });
  const photo = panel.getByRole("group", { name: /^The photo — drag/ });
  await expect(photo.locator("img")).toHaveAttribute(
    "src",
    /^\/media\/gallery\//,
  );
  await expect
    .poll(() =>
      photo.locator("img").evaluate((i: HTMLImageElement) => i.naturalWidth),
    )
    .toBeGreaterThan(0);
  await expect(panel.getByRole("radio", { name: "Hidden" })).toBeChecked();
  // The new photo is first in ALL PHOTOS.
  await expect(page.locator("ol").last().locator("> li").first()).toContainText(
    "No caption yet",
  );

  // Showing without a caption: refused in words.
  await panel.locator("label", { hasText: "Showing in the gallery" }).click();
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(
    panel.getByText(
      "Give it a caption — up to 80 characters. It shows under the photo.",
    ),
  ).toBeVisible();

  await panel.getByLabel("Caption").fill(caption);
  await panel.locator("label", { hasText: "Weddings" }).click();
  await panel
    .getByLabel("Describe this photo (alt text)")
    .fill(`A green cake ${tag}`);
  await photo.focus();
  await page.keyboard.press("ArrowDown");
  await expect(photo).toHaveAccessibleName(/now 50% 55%\)$/);
  await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze()
    .then((r) => expect(r.violations).toEqual([]));
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByText("Saved — on the site from the next page load."),
  ).toBeVisible();
  await expect(page.locator("ol").last().locator("> li").first()).toContainText(
    caption,
  );
  await expect(page.locator("ol").last().locator("> li").first()).toContainText(
    "Weddings",
  );

  // On the gallery page, first, cropped around the focal point.
  await page.goto("/gallery");
  const tile = page
    .getByRole("img", { name: `A green cake ${tag}` })
    .or(page.locator("li", { hasText: caption }).locator("img"))
    .first();
  await expect(tile).toBeVisible();
  await expect(tile).toHaveCSS("object-position", "50% 55%");

  // Delete this photo.
  await page.goto("/admin/gallery");
  await page.getByRole("link", { name: `Edit ${caption}` }).click();
  await panel.getByRole("button", { name: "Delete this photo" }).click();
  const dialog = page.getByRole("dialog", {
    name: "Delete this photo for good?",
  });
  await expect(dialog).toContainText(
    "It leaves the gallery and the Home page now.",
  );
  await dialog.getByRole("button", { name: "Delete it" }).click();
  await expect(
    page.getByText("Deleted — it is off the gallery and the Home page."),
  ).toBeVisible();
  await expect(page.getByText(caption)).toHaveCount(0);
});

test("the phone: Edit photo is its own screen with Back to Gallery", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "phone", "the phone layout");
  await signIn(page, "Linda");
  await page.goto("/admin/gallery");
  await page
    .getByRole("link", { name: /^Edit / })
    .first()
    .click();
  await expect(page.getByRole("heading", { name: "Edit photo" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "All photos" })).toBeHidden();
  await page.getByRole("link", { name: "‹ Back to Gallery" }).click();
  await expect(page.getByRole("heading", { name: "All photos" })).toBeVisible();
});
