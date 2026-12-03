import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { eq, like } from "drizzle-orm";
import { connect } from "../src/db/client";
import { enquiries, mailSends, orders, uploads } from "../src/db/schema";
import { addDays, londonDate } from "../src/lib/london-time";
import { signIn } from "./admin-helpers";

// Slice 9.8c: Turn into an order (§9.6 From an enquiry, §7.3) — Add an order filled in from the enquiry with its
// pictures, Save → Ordered, the order and the enquiry linking to each other. Its own enquiry and order, removed after.
const tag = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
// A far day of its own per run, so the counts are this test's alone.
const day = addDays(
  londonDate(new Date()),
  300 + Math.floor(Math.random() * 300),
);

test.afterAll(async () => {
  const { db, close } = connect();
  try {
    await db
      .delete(mailSends)
      .where(like(mailSends.to, `%-${tag}@example.com`));
    await db.delete(orders).where(like(orders.customerName, `% ${tag}`));
    await db.delete(enquiries).where(like(enquiries.name, `% ${tag}`));
  } finally {
    await close();
  }
});

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "desktop", "Shared data: one viewport");
});

test("Turn into an order: filled in, its picture attached, Save → Ordered and linked both ways", async ({
  page,
}) => {
  const ref = `BBL-E2E-${tag}`;
  const { db, close } = connect();
  try {
    const [e] = await db
      .insert(enquiries)
      .values({
        reference: ref,
        token: `e2e-order-${tag}-xxxxxxxxxxxxxxxx`,
        formKey: `e2e-order-${tag}`,
        status: "replied",
        answers: {
          occasion: "Wedding",
          date: day,
          flexible: false,
          venue: "Hopetoun House, South Queensferry EH30 9SL",
          dietary: ["No nuts"],
          anything: "Three tiers, ivory buttercream, sugar peonies.",
        },
        name: `Mairi ${tag}`,
        email: `mairi-${tag}@example.com`,
        phone: "+447700900123",
      })
      .returning();
    await db.insert(uploads).values({
      purpose: "enquiry",
      formKey: crypto.randomUUID(),
      name: "peonies.jpg",
      fileKey: `e2e/${tag}/missing.jpg`,
      thumbKey: `e2e/${tag}/missing-thumb.jpg`,
      bytes: 1000,
      width: 800,
      height: 600,
      enquiryId: e.id,
    });
  } finally {
    await close();
  }

  await signIn(page, "Linda");
  await page.goto(`/admin/enquiries/${ref}`);
  const next = page.getByRole("region", { name: "What next" });
  await expect(
    next.getByText(
      "Opens Add an order with everything above filled in. Add the date, the price and anything you agreed, then save.",
    ),
  ).toBeVisible();
  await next.getByRole("link", { name: "Turn into an order" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/orders/new\\?from=${ref}$`));

  // Filled in from the enquiry (§9.6).
  await expect(
    page.getByRole("link", { name: `From enquiry ${ref}` }),
  ).toBeVisible();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
    `Mairi ${tag}`,
  );
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(
    `mairi-${tag}@example.com`,
  );
  await expect(page.getByLabel("Phone", { exact: true })).toHaveValue(
    "07700 900123",
  );
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue(day);
  await expect(page.getByLabel("Address", { exact: true })).toHaveValue(
    "Hopetoun House",
  );
  await expect(page.getByLabel("Town", { exact: true })).toHaveValue(
    "South Queensferry",
  );
  await expect(page.getByLabel("Postcode", { exact: true })).toHaveValue(
    "EH30 9SL",
  );
  await expect(page.getByLabel("What it is", { exact: true })).toHaveValue(
    "Three tiers, ivory buttercream, sugar peonies.",
  );
  await expect(page.getByLabel("Allergy note", { exact: true })).toHaveValue(
    "No nuts",
  );
  await expect(page.getByLabel("Serves", { exact: true })).toHaveValue("");
  await expect(
    page.getByRole("button", { name: "Remove peonies.jpg" }),
  ).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(results.violations).toEqual([]);

  await page
    .locator("label")
    .filter({ hasText: /^Afternoon/ })
    .click();
  await page.getByLabel("Serves", { exact: true }).fill("100");
  await page.getByLabel("Total", { exact: true }).fill("380");
  await page.getByRole("button", { name: "Save the order" }).first().click();
  await expect(page).toHaveURL(/\/admin\/orders\/BBL-\d{4}-\d{4}\?saved=1$/);
  const number = page.url().match(/(BBL-\d{4}-\d{4})/)![1];

  // The order points back to the enquiry; the enquiry is Ordered and points at the order.
  await page.getByRole("link", { name: ref }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/enquiries/${ref}$`));
  await expect(page.getByText("Ordered", { exact: true })).toBeVisible();
  await expect(next.getByText(`Turned into order ${number}.`)).toBeVisible();
  await expect(
    next.getByRole("link", { name: "Turn into an order" }),
  ).toHaveCount(0);
  await expect(
    next.getByRole("button", { name: "Close this enquiry" }),
  ).toHaveCount(0);
  {
    const c = connect();
    try {
      const [row] = await c.db
        .select({ status: enquiries.status })
        .from(enquiries)
        .where(eq(enquiries.reference, ref));
      expect(row.status).toBe("ordered");
    } finally {
      await c.close();
    }
  }

  // An Ordered enquiry no longer fills in a new order.
  await page.goto(`/admin/orders/new?from=${ref}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Add an order" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: `From enquiry ${ref}` }),
  ).toHaveCount(0);
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("");
});
