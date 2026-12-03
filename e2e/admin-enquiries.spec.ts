import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { like } from "drizzle-orm";
import { connect } from "../src/db/client";
import { enquiries } from "../src/db/schema";
import { signIn } from "./admin-helpers";

// Slice 9.8a: the Enquiries list (§9.10; 936:8383, phone 1251:9371) — “{n} waiting · oldest …”, the note, the
// filters with Possible spam, the rows (name, the answers' line, the age, the status, Open). Its own enquiries,
// removed afterwards.
const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
let n = 0;

async function enquiry(
  first: string,
  status: string,
  hours: number,
  answers: Record<string, unknown>,
) {
  n += 1;
  const { db, close } = connect();
  try {
    const name = `${first} Enqtest${stamp}`;
    await db.insert(enquiries).values({
      reference: `BBL-E2E-${stamp}-${n}`,
      token: `e2e-${stamp}-${n}`,
      formKey: `e2e-${stamp}-${n}`,
      status,
      answers,
      name,
      createdAt: new Date(Date.now() - hours * 3_600_000),
    });
    return name;
  } finally {
    await close();
  }
}

test.afterAll(async () => {
  const { db, close } = connect();
  try {
    await db.delete(enquiries).where(like(enquiries.name, `%Enqtest${stamp}`));
  } finally {
    await close();
  }
});

test("the list: header, note, a row with its line, age and status; filters; no overflow; axe", async ({
  page,
}) => {
  const mairi = await enquiry("Mairi", "new", 0, {
    occasion: "Wedding",
    date: "2027-06-20",
    servings: "70 – 120",
    budget: "£250 – 400",
  });
  const priya = await enquiry("Priya", "replied", 72, {
    occasion: "Christening",
    flexible: true,
    servings: "Not sure yet",
  });
  await signIn(page, "Erin");
  await page.goto("/admin/enquiries");
  await expect(
    page.getByRole("heading", { name: "Enquiries", level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByText(/^(\d+ waiting · oldest .+|Nothing waiting)$/),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Reply by email from your own inbox. Once you have agreed it, use Turn into an order — an enquiry never becomes an order by itself.",
    ),
  ).toBeVisible();

  const row = page.getByRole("link", { name: new RegExp(`^${mairi}`) });
  await expect(row).toContainText("Wedding · 20 June 2027 · 70–120 · £250–400");
  await expect(row).toContainText("just now");
  await expect(row.getByText("New", { exact: true })).toBeVisible();
  await expect(row.getByText("Open", { exact: true })).toBeVisible();
  await expect(row).toHaveAttribute(
    "href",
    new RegExp(`^/admin/enquiries/BBL-E2E-${stamp}-\\d+$`),
  );

  const wide = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(wide).toBeLessThanOrEqual(0);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(results.violations).toEqual([]);

  // Replied: the filter keeps it; a flexible date and “Not sure yet” read “Christening · flexible”.
  const filters = page.getByRole("navigation", { name: "Show enquiries" });
  await filters.getByRole("link", { name: "Replied", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/enquiries\?filter=replied$/);
  await expect(
    filters.getByRole("link", { name: "Replied", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  const replied = page.getByRole("link", { name: new RegExp(`^${priya}`) });
  await expect(replied).toContainText("Christening · flexible");
  await expect(replied).toContainText("3 days ago");
  await expect(replied.getByText("Replied", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("link", { name: new RegExp(`^${mairi}`) }),
  ).toHaveCount(0);
});

test("Possible spam: its own filter, left out of All", async ({ page }) => {
  const spam = await enquiry("Spammy", "spam", 0, { occasion: "Birthday" });
  await signIn(page, "Esme");
  await page.goto("/admin/enquiries");
  await expect(
    page.getByRole("link", { name: new RegExp(`^${spam}`) }),
  ).toHaveCount(0);
  await page
    .getByRole("navigation", { name: "Show enquiries" })
    .getByRole("link", { name: "Possible spam", exact: true })
    .click();
  await expect(page).toHaveURL(/\?filter=spam$/);
  const row = page.getByRole("link", { name: new RegExp(`^${spam}`) });
  await expect(row.getByText("Possible spam", { exact: true })).toBeVisible();
});

test("a Helper is sent to Today", async ({ page }) => {
  await signIn(page, "Hedda", "helper");
  await page.goto("/admin/enquiries");
  await expect(page).toHaveURL(/\/admin\/today\?for=owner$/);
});
