import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { signIn } from "./admin-helpers";

// Slice 9.4c: page photos (§9.12; Bohoka 2026-11-30: the two About Linda photos) — Replace, the focal point, the
// description; the About page shows them at once.
test("the About portrait: add, focal point, description; on the About page at once", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "the photos are shared: one viewport",
  );
  test.setTimeout(90_000);
  const alt = `Linda in her kitchen ${Date.now().toString(36)}`;
  await signIn(page, "Linda");
  await page.goto("/admin/content");
  await expect(page.getByText(/· 2 page photos$/)).toBeVisible();
  const row = page.locator("li", {
    has: page.getByRole("heading", { name: "About Linda — the portrait" }),
  });

  // Too small: refused in words, nothing changes.
  const pick = async (w: number, h: number, colour: string) => {
    const chooser = page.waitForEvent("filechooser");
    await row
      .getByRole("button", {
        name: /^(Replace|Add) About Linda — the portrait$/,
      })
      .click();
    await (
      await chooser
    ).setFiles({
      name: "linda.jpg",
      mimeType: "image/jpeg",
      buffer: await sharp({
        create: { width: w, height: h, channels: 3, background: colour },
      })
        .jpeg()
        .toBuffer(),
    });
  };
  await pick(900, 1200, "#c8b4e8");
  await expect(
    row.getByText(
      "That photo is too small — it needs at least 1600 pixels on its long side. Nothing was changed.",
    ),
  ).toBeVisible();

  await pick(1800, 2400, "#e8b4c8");
  const box = row.getByRole("group", {
    name: /^About Linda — the portrait — drag/,
  });
  await expect(box.locator("img")).toHaveAttribute(
    "src",
    /^\/media\/pages\/about-portrait\//,
  );
  await expect(box).toHaveAccessibleName(/now 50% 50%\)$/);
  // The picture really loads (the site serves the pages/ folder).
  const src = (await box.locator("img").getAttribute("src"))!;
  const served = await page.request.get(src);
  expect([served.status(), served.headers()["content-type"]]).toEqual([
    200,
    "image/jpeg",
  ]);
  await expect
    .poll(() =>
      box.locator("img").evaluate((i: HTMLImageElement) => i.naturalWidth),
    )
    .toBeGreaterThan(0);
  await box.focus();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(box).toHaveAccessibleName(/now 50% 40%\)$/);
  await row.getByLabel("Describe this photo").fill(alt);
  // "Saved." is already there from the focal point: wait for this save's own answer.
  const saved = page.waitForResponse(
    (r) =>
      r.request().method() === "POST" && r.url().includes("/admin/content"),
  );
  await row.getByLabel("Describe this photo").blur();
  await saved;
  await expect(
    page.getByRole("status").filter({ hasText: "Saved." }),
  ).toHaveCount(1);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);

  await page.goto("/about");
  const img = page.getByRole("img", { name: alt });
  await expect(img).toBeVisible();
  await expect(img).toHaveCSS("object-position", "50% 40%");
  await expect(img).toHaveCSS("object-fit", "cover");
  await expect
    .poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth))
    .toBeGreaterThan(0);
});
