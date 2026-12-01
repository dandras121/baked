import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { signIn } from "./admin-helpers";

// Slice 9.7a: Settings (§9.14, §11.1) — the fields as drawn plus the spec's, errors in words, Save applies from the
// next page load (the delivery charge on the delivery page and in checkout). What it changes, it puts back.
test.describe.configure({ mode: "serial" });

test("the screen: every group, the saved values, the kitchen's allergens as tick boxes", async ({
  page,
}) => {
  await signIn(page, "Linda");
  await page.goto("/admin/settings");
  await expect(
    page.getByRole("heading", { level: 1, name: "Settings" }),
  ).toBeVisible();
  for (const g of [
    "Prices",
    "Delivery",
    "Business details",
    "Allergens and social",
  ])
    await expect(page.getByRole("heading", { name: g })).toBeVisible();
  await expect(page.getByLabel("Bespoke starts at")).toHaveValue("£160");
  await expect(page.getByLabel("Phone")).toHaveValue(/\+44 7884 199103/);
  await expect(page.getByRole("checkbox", { name: "Sesame" })).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "Celery" }),
  ).not.toBeChecked();
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);
});

test("errors in words; the delivery charge on the delivery page; then back to Free", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "Settings are shared: one viewport",
  );
  await signIn(page, "Linda");
  await page.goto("/admin/settings");
  const charge = page.getByLabel("Delivery charge");
  const before = await charge.inputValue();
  await page.getByLabel("Postcode districts we deliver to").fill("Edinburgh");
  await page.getByLabel("Second attempt").fill("£0.20");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByText("Nothing was saved — see the fields marked below."),
  ).toBeVisible();
  await expect(
    page.getByText("EH1–EH42 or EH47 are fine; “Edinburgh” is not."),
  ).toBeVisible();
  await expect(
    page.getByText("£0 — the redelivery is then free — or £0.30 to £1,000."),
  ).toBeVisible();
  await page.reload();

  await charge.fill("£5");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByText("Saved — the site shows it from the next page load."),
  ).toBeVisible();
  await expect(page.getByLabel("Delivery charge")).toHaveValue("£5");
  await page.goto("/delivery-and-collection");
  await expect(
    page.getByText(/Delivery is £5 anywhere I deliver/),
  ).toBeVisible();

  await page.goto("/admin/settings");
  await page.getByLabel("Delivery charge").fill(before);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByText("Saved — the site shows it from the next page load."),
  ).toBeVisible();
  await page.goto("/delivery-and-collection");
  await expect(page.getByText(/Delivery is £5 anywhere I deliver/)).toHaveCount(
    0,
  );
});
