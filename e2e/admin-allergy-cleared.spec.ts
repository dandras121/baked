import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { like } from "drizzle-orm";
import { connect } from "../src/db/client";
import { orderLines, orders } from "../src/db/schema";
import { addDays, londonDate } from "../src/lib/london-time";
import { signIn } from "./admin-helpers";

// Slice 10.2c: an allergy note cleared by the 03:00 job reads “Cleared after 90 days” (§10.10).
const tag = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const number = `BBL-2025-${String(Math.floor(Math.random() * 90000) + 10000)}`;
const day = addDays(londonDate(new Date()), -120);

test.beforeAll(async () => {
  const { db, close } = connect();
  try {
    const [o] = await db
      .insert(orders)
      .values({
        number,
        token: `cleared-${tag}-${Math.random().toString(36).slice(2)}-padding`,
        date: day,
        earliestDate: day,
        handover: "collection",
        customerName: `Isla ${tag}`,
        email: `isla-${tag}@example.com`,
        phone: "07700 900 001",
        allergyNote: null,
        allergyClearedAt: new Date(),
        status: "completed",
        consents: {},
        totalPence: 18500,
        amountReceivedPence: 18500,
        snapshot: {},
        confirmedAt: new Date(),
      })
      .returning();
    await db.insert(orderLines).values({
      orderId: o.id,
      position: 1,
      slug: "the-lothian",
      name: "The Lothian",
      sizeLine: "Two tiers · serves 24",
      pricePence: 18500,
      allergenText: "Contains gluten (wheat), eggs and milk.",
      allergenKeys: [],
    });
  } finally {
    await close();
  }
});

test.afterAll(async () => {
  const { db, close } = connect();
  try {
    await db.delete(orders).where(like(orders.customerName, `% ${tag}`));
  } finally {
    await close();
  }
});

test("Order detail and Print read “Cleared after 90 days” where the allergy note was", async ({
  page,
}, info) => {
  await signIn(page, "Linda");
  await page.goto(`/admin/orders/${number}`);
  const note = page.getByRole("region", { name: "Allergy note" });
  await expect(note).toContainText("Cleared after 90 days");
  await page.screenshot({
    path: `.shots/10.2c-cleared-${info.project.name}.png`,
  });
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(axe.violations).toEqual([]);
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("[data-print-sheet]")).toContainText(
    "Cleared after 90 days",
  );
});

test("Export CSV: the allergy column reads “Cleared after 90 days”", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "Desktop only (§9.1)");
  await signIn(page, "Linda");
  await page.goto(`/admin/orders?q=${tag}&status=all`);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Export CSV" }).click(),
  ]);
  const text = await readFile((await download.path())!, "utf8");
  const rows = text.slice(1).trimEnd().split("\r\n");
  expect(rows).toHaveLength(2);
  expect(rows[1]).toContain(
    '"Contains gluten (wheat), eggs and milk.",Cleared after 90 days,',
  );
});
