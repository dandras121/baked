import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { like } from "drizzle-orm";
import { connect } from "../src/db/client";
import { complaints, contactMessages } from "../src/db/schema";
import { signIn } from "./admin-helpers";

// Slice 9.8d: Complaints (§9.10; 1801:13318, 1801:13365) and the stored website message (§8.3) — read-only, Owner.
const tag = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const ref = `BBL-2099-C-${tag}`;
const spamRef = `BBL-2099-C-${tag}s`;
let messageId = 0;

test.beforeAll(async () => {
  const { db, close } = connect();
  try {
    // Newest of all (a far future “sent”), so they lead the list.
    await db.insert(complaints).values([
      {
        reference: ref,
        formKey: `e2e-${tag}-1`,
        orderNumber: "BBL-2099-0001",
        name: `Kirsty ${tag}`,
        email: `kirsty-${tag}@example.com`,
        body: "The top tier had slipped a little.",
        wanted: "Repair",
        createdAt: new Date("2099-03-02T18:42:00Z"),
      },
      {
        reference: spamRef,
        formKey: `e2e-${tag}-2`,
        status: "spam",
        name: `Bot ${tag}`,
        email: `bot-${tag}@example.com`,
        body: "Buy now",
        createdAt: new Date("2099-03-01T10:00:00Z"),
      },
    ]);
    const [m] = await db
      .insert(contactMessages)
      .values({
        formKey: `e2e-${tag}-m`,
        name: `Shona ${tag}`,
        email: `shona-${tag}@example.com`,
        phone: "+447700900127",
        message: "Do you make cupcakes?",
        page: "/contact",
      })
      .returning();
    messageId = m.id;
  } finally {
    await close();
  }
});

test.afterAll(async () => {
  const { db, close } = connect();
  try {
    await db.delete(complaints).where(like(complaints.formKey, `e2e-${tag}-%`));
    await db
      .delete(contactMessages)
      .where(like(contactMessages.formKey, `e2e-${tag}-%`));
  } finally {
    await close();
  }
});

test("Complaints (n) under the Enquiries list → the list → a complaint, read-only", async ({
  page,
}) => {
  await signIn(page, "Linda");
  await page.goto("/admin/enquiries");
  await page.getByRole("link", { name: /^Complaints \(\d+\) →$/ }).click();
  await expect(page).toHaveURL(/\/admin\/complaints$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Complaints" }),
  ).toBeVisible();
  const list = page.getByRole("list", { name: "Complaints" });
  const mine = list.getByRole("link", {
    name: `${ref}, Kirsty ${tag}, BBL-2099-0001 · 2 Mar 2099`,
  });
  await expect(mine).toContainText(`${ref} · Kirsty ${tag}`);
  await expect(
    list.getByRole("link", {
      name: `${spamRef}, Bot ${tag}, Possible spam, No order · 1 Mar 2099`,
    }),
  ).toContainText("Possible spam");
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);

  await mine.click();
  await expect(page).toHaveURL(new RegExp(`/admin/complaints/${ref}$`));
  await expect(
    page.getByRole("heading", { level: 1, name: ref }),
  ).toBeVisible();
  await expect(page.getByText("Complaint · read-only")).toBeVisible();
  await expect(
    page.getByRole("link", { name: `kirsty-${tag}@example.com` }),
  ).toHaveAttribute("href", `mailto:kirsty-${tag}@example.com`);
  await expect(
    page.getByText(
      "BBL-2099-0001 — no order with this number and e-mail address",
    ),
  ).toBeVisible();
  await expect(page.getByText("Monday 2 March 2099, 18:42")).toBeVisible();
  await expect(
    page.getByText("The top tier had slipped a little."),
  ).toBeVisible();
  await expect(page.getByText("Repair", { exact: true })).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);
  await page.getByRole("link", { name: "‹ Back to complaints" }).click();
  await expect(page).toHaveURL(/\/admin\/complaints$/);
});

test("possible spam says so", async ({ page }) => {
  await signIn(page, "Linda");
  await page.goto(`/admin/complaints/${spamRef}`);
  await expect(page.getByText(/^This came in as possible spam/)).toBeVisible();
  await expect(page.getByText("Not chosen")).toBeVisible();
  await expect(page.getByText("No order", { exact: true })).toBeVisible();
});

test("the website message the alert links to", async ({ page }) => {
  await signIn(page, "Linda");
  await page.goto(`/admin/messages/${messageId}`);
  await expect(
    page.getByRole("heading", { level: 1, name: `Shona ${tag}` }),
  ).toBeVisible();
  await expect(page.getByText("Website message · read-only")).toBeVisible();
  await expect(page.getByText("Do you make cupcakes?")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "07700 900127" }),
  ).toHaveAttribute("href", "tel:+447700900127");
  await expect(page.getByText("/contact", { exact: true })).toBeVisible();
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);
});

test("Owner only; unknown ones are Not found", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "One viewport is enough");
  await signIn(page, "Linda");
  await page.goto("/admin/complaints/BBL-2099-C-nothing");
  await expect(
    page.getByRole("heading", { level: 1, name: "Not found" }),
  ).toBeVisible();
  await page.goto("/admin/messages/999999999");
  await expect(
    page.getByRole("heading", { level: 1, name: "Not found" }),
  ).toBeVisible();
  await page.context().clearCookies();
  await signIn(page, "Fiona", "helper");
  for (const path of [
    "/admin/complaints",
    `/admin/complaints/${ref}`,
    `/admin/messages/${messageId}`,
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/today\?for=owner$/);
  }
});
