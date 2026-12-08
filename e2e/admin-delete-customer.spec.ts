import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { eq, inArray, like } from "drizzle-orm";
import { connect } from "../src/db/client";
import { emailHash } from "../src/db/consent-repo";
import {
  adminLog,
  complaints,
  consentEvents,
  enquiries,
  orderLines,
  orders,
} from "../src/db/schema";
import { signIn } from "./admin-helpers";

// Slice 9.9c: Delete this customer (§9.17) and Delete this enquiry (§9.10).
const tag = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const n = () => String(Math.floor(Math.random() * 90000) + 10000);
const upcoming = `BBL-2099-${n()}`;
const done = `BBL-2099-${n()}`;
const doneMail = `isla-${tag}@example.com`;
const noEmail = `BBL-2099-E-${tag}n`;
const complaint = `BBL-2099-C-${tag}`;
const complaintMail = `kirsty-${tag}@example.com`;
let doneToken = "";
const ids: number[] = [];

test.beforeAll(async () => {
  const { db, close } = connect();
  try {
    for (const [number, status, name, email] of [
      [upcoming, "confirmed", `Ross ${tag}`, `ross-${tag}@example.com`],
      [done, "completed", `Isla ${tag}`, doneMail],
    ] as const) {
      const [o] = await db
        .insert(orders)
        .values({
          number,
          kind: "manual",
          status,
          token: `del-${tag}-${Math.random().toString(36).slice(2)}-padding`,
          date: "2099-05-02",
          earliestDate: "2099-05-02",
          handover: "delivery",
          deliveryWindow: "morning",
          address: "48 Preston Road",
          town: "Linlithgow",
          postcode: "EH49 6HH",
          customerName: name,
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
      ids.push(o.id);
      if (number === done) doneToken = o.token;
      await db.insert(orderLines).values({
        orderId: o.id,
        position: 1,
        slug: "bramble-cream",
        name: "Bramble & Cream",
        sizeLine: "Single tier · serves 12",
        message: "Happy birthday Isla",
        pricePence: 9500,
        allergenText: "Contains eggs and milk.",
        allergenKeys: [],
      });
    }
    await db.insert(enquiries).values({
      reference: noEmail,
      token: `e2e-${tag}-n`,
      formKey: `e2e-${tag}-n`,
      answers: { occasion: "Birthday" },
      callMe: true,
      name: `Ross ${tag}`,
      phone: "+447700900127",
    });
    await db.insert(complaints).values({
      reference: complaint,
      formKey: `e2e-${tag}-c`,
      name: `Kirsty ${tag}`,
      email: complaintMail,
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
    await db.delete(orders).where(inArray(orders.id, ids));
    await db.delete(adminLog).where(like(adminLog.what, `%${tag}%`));
    await db
      .delete(consentEvents)
      .where(
        inArray(consentEvents.emailHash, [
          emailHash(doneMail),
          emailHash(complaintMail),
        ]),
      );
  } finally {
    await close();
  }
});

test("an upcoming order: Delete this customer is off, with the reason under it", async ({
  page,
}) => {
  await signIn(page, "Linda");
  await page.goto(`/admin/orders/${upcoming}`);
  const their = page.getByRole("region", { name: "Their data" });
  const del = their.getByRole("button", { name: "Delete this customer" });
  await expect(del).toBeDisabled();
  await expect(del).toHaveAccessibleDescription(
    "Cancel or complete their upcoming order first.",
  );
  await expect(
    their.getByText("Cancel or complete their upcoming order first."),
  ).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);
});

test("Delete their data: the order stays as “Deleted customer” without contact details; the old status link stops", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "Deletes shared data once");
  await signIn(page, "Linda");
  await page.goto(`/admin/orders/${done}`);
  const del = page
    .getByRole("region", { name: "Their data" })
    .getByRole("button", { name: "Delete this customer" });
  await del.click();
  const dialog = page.getByRole("dialog", {
    name: `Delete everything about Isla ${tag}? Orders are kept without their name, e-mail, phone and address, because tax law needs them for 6 years. This cannot be undone.`,
  });
  await expect(dialog).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);
  await dialog.getByRole("button", { name: "Keep it" }).click();
  await expect(dialog).toBeHidden();
  await del.click();
  await dialog.getByRole("button", { name: "Delete their data" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/^Deleted customer ·/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Their data" })).toHaveCount(0);
  await expect(page.getByText(doneMail)).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Message the customer" }),
  ).toHaveCount(0);
  await expect(
    page.getByText("Deleted the customer’s data — the order is kept for tax"),
  ).toBeVisible();
  const { db, close } = connect();
  try {
    const [o] = await db.select().from(orders).where(eq(orders.number, done));
    expect(o).toMatchObject({ email: "", address: null, postcode: null });
  } finally {
    await close();
  }
  await page.context().clearCookies();
  await page.goto(`/my-order/${doneToken}`);
  await expect(
    page.getByRole("heading", { name: "Let me send you a new one" }),
  ).toBeVisible();
});

test("an enquiry without an e-mail: Delete this enquiry → confirm → gone", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "Deletes shared data once");
  await signIn(page, "Linda");
  await page.goto(`/admin/enquiries/${noEmail}`);
  const card = page.getByRole("region", { name: "Customer data" });
  await expect(
    card.getByRole("link", { name: "Export this customer’s data" }),
  ).toHaveCount(0);
  await card.getByRole("button", { name: "Delete this enquiry" }).click();
  const dialog = page.getByRole("dialog", {
    name: "Delete this enquiry and its pictures? This cannot be undone.",
  });
  await dialog.getByRole("button", { name: "Delete it" }).click();
  await expect(page).toHaveURL(/\/admin\/enquiries$/);
  await page.goto(`/admin/enquiries/${noEmail}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Not found" }),
  ).toBeVisible();
});

test("the complaint page deletes the customer too and goes back to Complaints", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "Deletes shared data once");
  await signIn(page, "Linda");
  await page.goto(`/admin/complaints/${complaint}`);
  await page.getByRole("button", { name: "Delete this customer" }).click();
  await page.getByRole("button", { name: "Delete their data" }).click();
  await expect(page).toHaveURL(/\/admin\/complaints$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Complaints" }),
  ).toBeVisible();
  await expect(
    page.locator(`a[href="/admin/complaints/${complaint}"]`),
  ).toHaveCount(0);
  await page.goto(`/admin/complaints/${complaint}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Not found" }),
  ).toBeVisible();
});

test("a Helper never sees Delete", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "One viewport is enough");
  await signIn(page, "Fiona", "helper");
  await page.goto(`/admin/orders/${upcoming}`);
  await expect(
    page.getByRole("button", { name: "Print the order" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Delete this customer" }),
  ).toHaveCount(0);
});
