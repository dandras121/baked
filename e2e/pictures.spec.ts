import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

// Slice 7.1b: Add up to three pictures on the bespoke form (§7.1, J 975:9114, tiles 660:4230 / 847:8173).
const octet = () => Math.floor(Math.random() * 254) + 1;
test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({
    "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}`,
  });
});

const colours = ["#c9a0dc", "#f4b6c2", "#a0c4dc", "#e8d3a0"];
async function picture(name: string, i = 0) {
  const buffer = await sharp({
    create: {
      width: 1200,
      height: 900,
      channels: 3,
      background: colours[i % 4],
    },
  })
    .jpeg()
    .toBuffer();
  return { name, mimeType: "image/jpeg", buffer };
}
const picker = (page: Page) => page.locator('input[type="file"]');
const tiles = (page: Page) =>
  page.getByRole("button", { name: "Add a picture" });

// The pictures are added on the flow's “Your idea” step (the form that had them is retired, 2026-12-17): the phone
// walks there through the occasion and “For when and for how many?”.
async function ready(page: Page) {
  await page.goto("/bespoke");
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await page.getByRole("button", { name: "Start enquiry" }).click();
  await page.getByRole("button", { name: "Wedding" }).click();
  await page.locator("[data-body] button[class*=sentence]").click();
  await page.getByRole("slider").fill("80");
  await page.getByRole("button", { name: "That’s my answer" }).click();
  await page
    .locator("dialog[open] [data-shown] label[data-state=available]")
    .first()
    .click();
  await page.getByRole("button", { name: "Dial that!" }).click();
  await page
    .getByRole("button", { name: "let’s talk about your idea" })
    .click();
  await expect(page.getByRole("textbox", { name: "Your idea" })).toBeVisible();
}

async function thumbShown(page: Page, name: string) {
  const img = page.getByRole("img", { name });
  await expect(img).toBeVisible();
  await expect
    .poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth))
    .toBe(400);
}

test("pictures upload as soon as picked, show their thumbnail, and come off with ×", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "the phone's flow");
  await ready(page);
  await expect(tiles(page)).toHaveCount(3);
  await picker(page).setInputFiles([
    await picture("inspiration-1.jpg", 0),
    await picture("venue.jpg", 1),
  ]);
  await thumbShown(page, "inspiration-1.jpg");
  await thumbShown(page, "venue.jpg");
  await expect(tiles(page)).toHaveCount(1);
  expect(
    await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze(),
  ).toHaveProperty("violations", []);
  await page.getByRole("button", { name: "Remove venue.jpg" }).click();
  await expect(page.getByRole("img", { name: "venue.jpg" })).toHaveCount(0);
  await expect(tiles(page)).toHaveCount(2);
});

test("the limits: too big as drawn (J), a wrong type, more than three", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "the phone's flow");
  await ready(page);
  await picker(page).setInputFiles({
    name: "peonies-4.heic",
    mimeType: "image/heic",
    buffer: Buffer.alloc(12 * 1024 * 1024 - 100),
  });
  await expect(page.getByText("That one is too big")).toBeVisible();
  await expect(
    page.getByText(
      "peonies-4.heic is 12 MB and the limit is 8 MB. JPG, PNG or HEIC, up to three pictures.",
    ),
  ).toBeVisible();
  await expect(tiles(page)).toHaveCount(3);

  await picker(page).setInputFiles({
    name: "notes.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4"),
  });
  await expect(
    page.getByText(
      "notes.pdf is not a picture I can open. JPG, PNG or HEIC, up to three pictures.",
    ),
  ).toBeVisible();

  // Named .jpg but not a picture: the server reads the bytes.
  await picker(page).setInputFiles({
    name: "fake.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("this is not a picture at all"),
  });
  await expect(
    page.getByText("fake.jpg is not a picture I can open."),
  ).toBeVisible();
  await expect(tiles(page)).toHaveCount(3);

  await picker(page).setInputFiles(
    await Promise.all([1, 2, 3, 4].map((i) => picture(`cake-${i}.jpg`, i))),
  );
  await expect(
    page.getByText("I kept the first three — remove one to swap it."),
  ).toBeVisible();
  await thumbShown(page, "cake-3.jpg");
  await expect(page.getByRole("img", { name: "cake-4.jpg" })).toHaveCount(0);
  await expect(tiles(page)).toHaveCount(0);
});

test("a picture is only reachable through its signed link", async ({
  request,
}) => {
  const r = await request.get(
    "/api/pictures/4b0c0e7e-1111-4222-8333-944455556666/file?u=zzzz&s=forged",
  );
  expect(r.status()).toBe(404);
});

// The phone, upright and on its side.
for (const [w, h] of [
  [402, 902],
  [874, 402],
] as const)
  test(`screenshots at ${w}`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "phone", "the phone's flow");
    await page.setViewportSize({ width: w, height: h });
    await ready(page);
    await picker(page).setInputFiles(await picture("inspiration-1.jpg", 0));
    await thumbShown(page, "inspiration-1.jpg");
    await page.screenshot({
      path: `.shots/7.1b/pictures-${w}.png`,
      fullPage: true,
    });
  });
