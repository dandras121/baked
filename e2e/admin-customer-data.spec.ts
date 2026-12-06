import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { like } from "drizzle-orm";
import { connect } from "../src/db/client";
import {
  adminLog,
  complaints,
  enquiries,
  orderLines,
  orders,
} from "../src/db/schema";
import { signIn } from "./admin-helpers";

// Slice 9.9b: Export this customer’s data (§9.17) — Order detail THEIR DATA, the Customer data card on Enquiry detail,
// the complaint page.
const tag = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const email = `isla-${tag}@example.com`;
const number = `BBL-2099-${String(Math.floor(Math.random() * 90000) + 10000)}`;
const enquiry = `BBL-2099-E-${tag}`;
const noEmail = `BBL-2099-E-${tag}n`;
const complaint = `BBL-2099-C-${tag}`;

test.beforeAll(async () => {
  const { db, close } = connect();
  try {
    const [o] = await db
      .insert(orders)
      .values({
        number,
        kind: "manual",
        token: `cust-${tag}-${Math.random().toString(36).slice(2)}-padding`,
        date: "2099-05-02",
        earliestDate: "2099-05-02",
        handover: "collection",
        customerName: `Isla ${tag}`,
        email,
        phone: "07700 900 000",
        phoneE164: "+447700900000",
        consents: {},
        totalPence: 9500,
        amountReceivedPence: 9500,
        snapshot: {},
        confirmedAt: new Date(),
      })
      .returning();
    await db.insert(orderLines).values({
      orderId: o.id,
      position: 1,
      slug: "bramble-cream",
      name: "Bramble & Cream",
      sizeLine: "Single tier · serves 12",
      pricePence: 9500,
      allergenText: "Contains eggs and milk.",
      allergenKeys: [],
    });
    await db.insert(enquiries).values([
      {
        reference: enquiry,
        token: `e2e-${tag}-e`,
        formKey: `e2e-${tag}-e`,
        answers: { occasion: "Birthday" },
        name: `Isla ${tag}`,
        email: email.toUpperCase(),
      },
      {
        reference: noEmail,
        token: `e2e-${tag}-n`,
        formKey: `e2e-${tag}-n`,
        answers: { occasion: "Birthday" },
        callMe: true,
        name: `Ross ${tag}`,
        phone: "+447700900127",
      },
    ]);
    await db.insert(complaints).values({
      reference: complaint,
      formKey: `e2e-${tag}-c`,
      orderId: o.id,
      orderNumber: number,
      name: `Isla ${tag}`,
      email,
      body: "The cream had split.",
    });
  } finally {
    await close();
  }
});

test.afterAll(async () => {
  const { db, close } = connect();
  try {
    await db.delete(enquiries).where(like(enquiries.formKey, `e2e-${tag}-%`));
    await db.delete(complaints).where(like(complaints.formKey, `e2e-${tag}-%`));
    await db.delete(orders).where(like(orders.customerName, `% ${tag}`));
    await db.delete(adminLog).where(like(adminLog.what, `%${tag}%`));
  } finally {
    await close();
  }
});

/** Downloads the ZIP the link gives and returns its entry names and customer.json. */
async function download(page: Page) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Export this customer’s data" }).click(),
  ]);
  expect(file.suggestedFilename()).toMatch(
    /^bakedbylinda-customer-data-\d{4}-\d{2}-\d{2}\.zip$/,
  );
  const zip = (await file.path())!;
  const names = execFileSync("unzip", ["-Z1", zip], { encoding: "utf8" })
    .trim()
    .split("\n");
  const dir = mkdtempSync(join(tmpdir(), "e2e-cust-"));
  execFileSync("unzip", ["-q", zip, "customer.json", "-d", dir]);
  const json = JSON.parse(readFileSync(join(dir, "customer.json"), "utf8"));
  return { names, json };
}

test("Order detail: THEIR DATA → Export this customer’s data gives the ZIP of everything with that address", async ({
  page,
}, info) => {
  await signIn(page, "Linda");
  await page.goto(`/admin/orders/${number}`);
  const their = page.getByRole("region", { name: "Their data" });
  await expect(their).toBeVisible();
  await expect(
    their.getByText(
      "Export gives the customer everything I hold. Delete is permanent and keeps only what tax law requires.",
    ),
  ).toBeVisible();
  const link = their.getByRole("link", {
    name: "Export this customer’s data",
  });
  await expect(link).toHaveAttribute(
    "href",
    `/admin/customer-data?order=${number}`,
  );
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);
  if (info.project.name !== "desktop") return;
  const { names, json } = await download(page);
  expect(names).toEqual(["customer.json", "orders.csv"]);
  expect(json.email).toBe(email);
  expect(json.orders.map((o: { number: string }) => o.number)).toEqual([
    number,
  ]);
  expect(json.enquiries.map((e: { reference: string }) => e.reference)).toEqual(
    [enquiry],
  );
  expect(
    json.complaints.map((c: { reference: string }) => c.reference),
  ).toEqual([complaint]);
});

test("Enquiry detail: the Customer data card; without an e-mail only Delete this enquiry", async ({
  page,
}) => {
  await signIn(page, "Linda");
  await page.goto(`/admin/enquiries/${enquiry}`);
  const card = page.getByRole("region", { name: "Customer data" });
  await expect(card).toBeVisible();
  await expect(card).toContainText(
    `Enquiry ${enquiry} · Isla ${tag}`.toUpperCase(),
    { ignoreCase: true },
  );
  await expect(
    card.getByText(
      "The customer is everyone with this e-mail address: enquiries, orders and complaints.",
    ),
  ).toBeVisible();
  await expect(
    card.getByRole("link", { name: "Export this customer’s data" }),
  ).toHaveAttribute("href", `/admin/customer-data?enquiry=${enquiry}`);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);
  await page.goto(`/admin/enquiries/${noEmail}`);
  await expect(
    page.getByRole("heading", { level: 1, name: `Ross ${tag}` }),
  ).toBeVisible();
  // Without an address the card offers only Delete this enquiry (9.9c).
  const bare = page.getByRole("region", { name: "Customer data" });
  await expect(
    bare.getByRole("button", { name: "Delete this enquiry" }),
  ).toBeVisible();
  await expect(
    bare.getByRole("link", { name: "Export this customer’s data" }),
  ).toHaveCount(0);
});

test("the complaint page exports too, and the export is logged without the address", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "One viewport is enough");
  await signIn(page, "Linda");
  await page.goto(`/admin/complaints/${complaint}`);
  const { names, json } = await download(page);
  expect(names).toEqual(["customer.json", "orders.csv"]);
  expect(json.complaints[0]).toMatchObject({
    reference: complaint,
    whatsWrong: "The cream had split.",
  });
  const { db, close } = connect();
  try {
    const log = await db
      .select()
      .from(adminLog)
      .where(like(adminLog.what, `%${complaint}%`));
    expect(log).toMatchObject([
      {
        byName: "Linda",
        area: "customers",
        what: `Exported the customer data of ${complaint}`,
      },
    ]);
  } finally {
    await close();
  }
});

test("Owner only: a Helper sees no THEIR DATA and the download sends them away", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "One viewport is enough");
  await signIn(page, "Fiona", "helper");
  await page.goto(`/admin/orders/${number}`);
  await expect(
    page.getByRole("button", { name: "Print the order" }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Their data" })).toHaveCount(0);
  await page.goto(`/admin/customer-data?order=${number}`);
  await expect(page).toHaveURL(/\/admin\/today\?for=owner$/);
});
