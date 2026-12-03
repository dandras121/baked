import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { like } from "drizzle-orm";
import { connect } from "../src/db/client";
import { orderLines, orders } from "../src/db/schema";
import { addDays, londonDate } from "../src/lib/london-time";
import { signIn } from "./admin-helpers";

// Slice 9.9a: Print the order and Export CSV (§9.17).
const tag = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const number = `BBL-2099-${String(Math.floor(Math.random() * 90000) + 10000)}`;
const day = addDays(
  londonDate(new Date()),
  400 + Math.floor(Math.random() * 200),
);

test.beforeAll(async () => {
  const { db, close } = connect();
  try {
    const [o] = await db
      .insert(orders)
      .values({
        number,
        kind: "manual",
        token: `print-${tag}-${Math.random().toString(36).slice(2)}-padding`,
        date: day,
        earliestDate: day,
        handover: "delivery",
        deliveryWindow: "morning",
        address: "48 Preston Road",
        town: "Linlithgow",
        postcode: "EH49 6HH",
        customerName: `Mairi ${tag}`,
        email: `mairi-${tag}@example.com`,
        phone: "07700 900 000",
        phoneE164: "+447700900000",
        cakeFor: "Mairi's 30th",
        allergyNote: "No nuts please",
        consents: {},
        totalPence: 28000,
        amountReceivedPence: 0,
        snapshot: {},
        confirmedAt: new Date(),
      })
      .returning();
    await db.insert(orderLines).values([
      {
        orderId: o.id,
        position: 1,
        slug: "the-lothian",
        name: "The Lothian",
        sizeLine: "Two tiers · serves 24",
        flavour: "Vanilla sponge",
        message: "=Happy 30th",
        pricePence: 18500,
        allergenText: "Contains gluten (wheat), eggs and milk.",
        allergenKeys: [],
      },
      {
        orderId: o.id,
        position: 2,
        slug: "bramble-cream",
        name: "Bramble & Cream",
        sizeLine: "Single tier · serves 12",
        message: null,
        pricePence: 9500,
        allergenText: "Contains eggs and milk.",
        allergenKeys: [],
      },
    ]);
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

test("Export CSV: the orders this search matches, one row per cake, money on the first row", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "Desktop only (§9.1)");
  await signIn(page, "Linda");
  await page.goto(`/admin/orders?q=${tag}`);
  const button = page.getByRole("link", { name: "Export CSV" });
  await expect(button).toHaveAttribute("href", `/admin/orders/export?q=${tag}`);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    button.click(),
  ]);
  expect(download.suggestedFilename()).toMatch(
    /^bakedbylinda-orders-\d{4}-\d{2}-\d{2}\.csv$/,
  );
  const text = await readFile((await download.path())!, "utf8");
  expect(text.startsWith("﻿Order number,Placed at,Date,Handover,")).toBe(true);
  const rows = text.slice(1).trimEnd().split("\r\n");
  expect(rows).toHaveLength(3);
  expect(rows[1]).toContain(`${number},`);
  expect(rows[1]).toContain(",'=Happy 30th,");
  expect(rows[1]).toContain(",+447700900000,");
  expect(rows[1]).toMatch(/,185\.00,280\.00,0\.00,280\.00,0\.00,Confirmed,no$/);
  expect(rows[2]).toMatch(
    /,Bramble & Cream,12,Single tier,,,Contains eggs and milk\.,No nuts please,95\.00,,,,,Confirmed,no$/,
  );
});

test("Export CSV is desktop only and Owner only", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "The phone layout");
  await signIn(page, "Linda");
  await page.goto("/admin/orders");
  await expect(
    page.getByRole("heading", { level: 1, name: "Orders" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Export CSV" })).toBeHidden();
  await page.context().clearCookies();
  await signIn(page, "Fiona", "helper");
  await page.goto("/admin/orders/export");
  await expect(page).toHaveURL(/\/admin\/today\?for=owner$/);
});

test("Print the order: one A4 page with the kitchen's facts, no money, no buttons", async ({
  page,
}, info) => {
  await signIn(page, "Linda");
  await page.goto(`/admin/orders/${number}`);
  await expect(
    page.getByRole("button", { name: "Print the order" }),
  ).toBeVisible();
  await page.emulateMedia({ media: "print" });
  const sheet = page.locator("[data-print-sheet]");
  await expect(sheet).toBeVisible();
  await expect(
    sheet.getByRole("heading", { level: 1, name: number }),
  ).toBeVisible();
  for (const t of [
    `Mairi ${tag}`,
    "07700 900000",
    "48 Preston Road, Linlithgow EH49 6HH",
    "Morning · 9am – 12pm",
    "Mairi's 30th",
    "Inscription: “=Happy 30th”",
    "No nuts please",
    "Contains eggs and milk.",
  ])
    await expect(sheet.getByText(t, { exact: true })).toBeVisible();
  await expect(sheet).not.toContainText("£");
  await expect(sheet.getByRole("button")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Print the order" }),
  ).toBeHidden();
  if (info.project.name === "desktop") {
    await page.screenshot({
      path: ".shots/9.9a/print-preview.png",
      fullPage: true,
    });
    const pdf = await page.pdf({ format: "A4" });
    expect(pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g)).toHaveLength(
      1,
    );
  }
});

test("a Helper can print too", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "One viewport is enough");
  await signIn(page, "Fiona", "helper");
  await page.goto(`/admin/orders/${number}`);
  await expect(
    page.getByRole("button", { name: "Print the order" }),
  ).toBeVisible();
});
