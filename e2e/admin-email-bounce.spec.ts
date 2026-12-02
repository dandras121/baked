import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { eq, like } from "drizzle-orm";
import { connect } from "../src/db/client";
import { mailSends, orders } from "../src/db/schema";
import { addDays, londonDate } from "../src/lib/london-time";
import { settled, signIn } from "./admin-helpers";

// Slice 9.7d: bounces (§8.4 Failures, §9.16) — a Bounced row with Fix and send (962:9189) and the note (962:9197);
// the order shows “E-mail bounced”; Save and send corrects the address on the order and sends again. Its own order
// and sends, removed afterwards. Changes shared data: desktop only, serial.
test.describe.configure({ mode: "serial" });

const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const NAME = `Neil Bouncetest${stamp}`;
const TO = `neil-${stamp}@bouncetest.example`;
const FIXED = `neil.fixed-${stamp}@bouncetest.example`;
const NUMBER = `BBL-2026-X${stamp.slice(-5)}`;
let orderId = 0;

test.beforeAll(async () => {
  const { db, close } = connect();
  try {
    const now = new Date();
    const date = addDays(londonDate(now), 12);
    const [o] = await db
      .insert(orders)
      .values({
        number: NUMBER,
        token: `bnc-${stamp}-padding-padding`,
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
        paymentIntentId: `pi_bnc_${stamp}`,
        snapshot: {},
        confirmedAt: now,
        emailBouncedAt: now,
      })
      .returning();
    orderId = o.id;
    await db.insert(mailSends).values({
      key: `order:${o.id}:2:${date}`,
      template: "two-days-before",
      data: { sample: true },
      to: TO,
      status: "bounced",
      bounce: "hard",
      bouncedAt: now,
      providerId: `outbox-bnc-${stamp}`,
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

const axe = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
    .violations;

test("a Bounced row: the tag, Fix and send on desktop, the note", async ({
  page,
}, info) => {
  await signIn(page, "Linda");
  await page.goto("/admin/emails");
  const row = await ourRow(page);
  await expect(row).toContainText("Bounced");
  await expect(row.getByRole("button", { name: /^Fix and send/ })).toBeVisible({
    visible: info.project.name !== "phone",
  });
  await expect(row.getByRole("button", { name: /^Send again/ })).toHaveCount(0);
  await expect(
    page.getByText(
      /A bounce means the address is wrong or the mailbox is full/,
    ),
  ).toBeVisible();
  expect(await axe(page)).toEqual([]);
});

test("the order says “E-mail bounced” with Fix and send", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "One viewport");
  await signIn(page, "Linda");
  await page.goto(`/admin/orders/${NUMBER}`);
  await expect(page.getByText("E-mail bounced")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Fix and send" }),
  ).toHaveAttribute("href", "/admin/emails");
});

test("Fix and send: a wrong address says so; Save and send corrects the order and sends again", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "Sends an e-mail: one viewport");
  await signIn(page, "Linda");
  await page.goto("/admin/emails");
  await (
    await ourRow(page)
  )
    .getByRole("button", { name: /^Fix and send/ })
    .click();
  const dialog = page.getByRole("dialog", { name: "Fix and send" });
  await expect(dialog).toBeVisible();
  const field = dialog.getByLabel("E-mail address");
  await expect(field).toHaveValue(TO);
  await settled(page);
  expect(await axe(page)).toEqual([]);
  await field.fill("neil at nowhere");
  await dialog.getByRole("button", { name: "Save and send" }).click();
  await expect(
    dialog.getByText(
      "That does not look like a full email address — nothing was sent.",
    ),
  ).toBeVisible();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await field.fill(FIXED);
  await dialog.getByRole("button", { name: "Save and send" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(`Fixed and sent to ${FIXED}.`)).toBeVisible();
  await expect(
    await ourRow(page, "Two days before (sent again)"),
  ).toBeVisible();
  const { db, close } = connect();
  try {
    const [o] = await db.select().from(orders).where(eq(orders.id, orderId));
    expect(o.email).toBe(FIXED);
    expect(o.emailBouncedAt).toBeNull();
    const again = await db
      .select({ to: mailSends.to, status: mailSends.status })
      .from(mailSends)
      .where(like(mailSends.key, `order:${orderId}:2:%:again:%`));
    expect(again).toEqual([{ to: FIXED, status: "sent" }]);
  } finally {
    await close();
  }
});

test("the outbox answers as Postmark would: a hard bounce marks the send Bounced and flags the order", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "Changes shared data: one viewport",
  );
  const { db, close } = connect();
  let id = 0;
  try {
    await db
      .update(orders)
      .set({ emailBouncedAt: null })
      .where(eq(orders.id, orderId));
    const now = new Date();
    const [s] = await db
      .insert(mailSends)
      .values({
        key: `order:${orderId}:12:dev-${stamp}`,
        template: "change-saved",
        data: { sample: true },
        to: FIXED,
        status: "sent",
        providerId: `outbox-dev-${stamp}`,
        subject: "Your order is changed",
        deadline: new Date(now.getTime() + 86_400_000),
        createdAt: now,
        sentAt: now,
      })
      .returning();
    id = s.id;
  } finally {
    await close();
  }
  await page.goto(`/dev/mail?id=${id}`);
  await page.getByRole("button", { name: "Hard bounce" }).click();
  await expect(page.getByRole("button", { name: "Hard bounce" })).toHaveCount(
    0,
  );
  const c = connect();
  try {
    const [s] = await c.db.select().from(mailSends).where(eq(mailSends.id, id));
    expect(s.status).toBe("bounced");
    const [o] = await c.db.select().from(orders).where(eq(orders.id, orderId));
    expect(o.emailBouncedAt).not.toBeNull();
    await c.db
      .delete(mailSends)
      .where(eq(mailSends.key, `alert:email-bounced:${id}`));
  } finally {
    await c.close();
  }
});
