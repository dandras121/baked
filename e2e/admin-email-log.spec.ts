import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { eq, like } from "drizzle-orm";
import { connect } from "../src/db/client";
import { mailSends, orders } from "../src/db/schema";
import { addDays, londonDate } from "../src/lib/london-time";
import { settled, signIn } from "./admin-helpers";

// Slice 9.7c: Emails · THE LAST 30 DAYS (§9.16, §8.4) — the log newest first with who, which e-mail, when and the
// result; Send again asks, sends the same e-mail as its own send and lists it at the top; read-only on the phone.
// Its own order and sends, removed afterwards.

const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const NAME = `Ailsa Logtest${stamp}`;
const TO = `ailsa-${stamp}@logtest.example`;
let orderId = 0;

test.beforeAll(async () => {
  const { db, close } = connect();
  try {
    const now = new Date();
    const date = addDays(londonDate(now), 12);
    const [o] = await db
      .insert(orders)
      .values({
        number: `BBL-2026-L${stamp.slice(-5)}`,
        token: `log-${stamp}-padding-padding`,
        date,
        earliestDate: date,
        handover: "delivery",
        deliveryWindow: "morning",
        postcode: "EH49 6HH",
        customerName: NAME,
        email: TO,
        phone: "07700 900 000",
        consents: {},
        totalPence: 28000,
        amountReceivedPence: 28000,
        paymentIntentId: `pi_log_${stamp}`,
        snapshot: {},
        confirmedAt: now,
      })
      .returning();
    orderId = o.id;
    await db.insert(mailSends).values({
      key: `order:${o.id}:2:${date}`,
      template: "two-days-before",
      data: { sample: true },
      to: TO,
      status: "sent",
      deadline: new Date(now.getTime() + 86_400_000),
      createdAt: now,
      sentAt: now,
    });
  } finally {
    await close();
  }
});

test.afterAll(async () => {
  const { db, close } = connect();
  try {
    await db.delete(mailSends).where(like(mailSends.to, `%${stamp}%`));
    if (orderId) await db.delete(orders).where(eq(orders.id, orderId));
  } finally {
    await close();
  }
});

/** The row of this test's send (Show more until it is in view, should other tests have sent since). */
async function ourRow(page: Page, which = "Two days before") {
  const log = page.getByRole("list", { name: "The last 30 days" });
  const row = log
    .getByRole("listitem")
    .filter({ hasText: NAME })
    .filter({ hasText: which });
  for (let i = 0; i < 10 && !(await row.count()); i++) {
    const more = page.getByRole("button", { name: "Show more" });
    if (!(await more.count())) break;
    await more.click();
  }
  return row.first();
}

test("the log: who, which e-mail, when, the result; Send again only on desktop", async ({
  page,
}, info) => {
  await signIn(page, "Linda");
  await page.goto("/admin/emails");
  await expect(
    page.getByRole("heading", { name: "The last 30 days" }),
  ).toBeVisible();
  const row = await ourRow(page);
  await expect(row).toBeVisible();
  await expect(row).toContainText("Sent");
  await expect(row).toContainText(/\d{1,2} \w{3} · \d{2}:\d{2}/);
  const button = row.getByRole("button", { name: /^Send again/ });
  await expect(button).toBeVisible({ visible: info.project.name !== "phone" });
  // No sideways scrolling at any width.
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);
});

test("Send again: asks, sends it as its own e-mail, and lists it at the top", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "Sends an e-mail: one viewport");
  await signIn(page, "Linda");
  await page.goto("/admin/emails");
  const row = await ourRow(page);
  await row.getByRole("button", { name: /^Send again/ }).click();
  const first = NAME.split(" ")[0];
  const dialog = page.getByRole("dialog", {
    name: `Send “Two days before” to ${first} again?`,
  });
  await expect(dialog).toBeVisible();
  await settled(page);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);
  await dialog.getByRole("button", { name: "Send again" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(`Sent again to ${NAME}.`)).toBeVisible();
  await expect(
    await ourRow(page, "Two days before (sent again)"),
  ).toBeVisible();
  const { db, close } = connect();
  try {
    const rows = await db
      .select({ key: mailSends.key, status: mailSends.status })
      .from(mailSends)
      .where(like(mailSends.key, `order:${orderId}:2:%:again:%`));
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("sent");
  } finally {
    await close();
  }
});
