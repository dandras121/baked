import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { eq, like, or } from "drizzle-orm";
import { connect } from "../src/db/client";
import { enquiries, mailSends, uploads } from "../src/db/schema";
import { settled, signIn } from "./admin-helpers";

// Slice 9.8b: Enquiry detail (§9.10; 936:8459, phone 1253:9642) — every answer, the contact, the photos, Reply by
// email (New → Replied), Close this enquiry / Reopen, Not spam. Its own enquiries, removed afterwards.
const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
let n = 0;

async function enquiry(
  status: string,
  extra: Partial<typeof enquiries.$inferInsert> = {},
) {
  n += 1;
  const reference = `BBL-E2E-${stamp}-${n}`;
  const { db, close } = connect();
  try {
    const [row] = await db
      .insert(enquiries)
      .values({
        reference,
        token: `e2e-detail-${stamp}-${n}-xxxxxxxxxxxx`,
        formKey: `e2e-detail-${stamp}-${n}`,
        status,
        answers: {
          occasion: "Wedding",
          date: "2027-06-20",
          flexible: true,
          servings: "70 – 120",
          area: "West Lothian",
          venue: "Hopetoun House, EH30 9SL",
          budget: "£250 – 400",
          finish: "Buttercream",
          flavour: "Lemon & elderflower",
          dietary: ["No nuts"],
          callMe: true,
          anything: "Three tiers, ivory buttercream, sugar peonies.",
        },
        name: `Mairi Detailtest${stamp}`,
        email: `mairi-${stamp}-${n}@example.com`,
        phone: "+447700900123",
        callMe: true,
        createdAt: new Date(Date.now() - 4 * 3_600_000),
        ...extra,
      })
      .returning();
    return row;
  } finally {
    await close();
  }
}

async function status(reference: string) {
  const { db, close } = connect();
  try {
    const [r] = await db
      .select({ status: enquiries.status })
      .from(enquiries)
      .where(eq(enquiries.reference, reference));
    return r?.status;
  } finally {
    await close();
  }
}

test.afterAll(async () => {
  const { db, close } = connect();
  try {
    await db
      .delete(mailSends)
      .where(
        or(
          like(mailSends.key, `%BBL-E2E-${stamp}-%`),
          like(mailSends.to, `%-${stamp}-%@example.com`),
        ),
      );
    await db
      .delete(enquiries)
      .where(like(enquiries.name, `%Detailtest${stamp}`));
  } finally {
    await close();
  }
});

test("the detail: every answer, the contact, the photos and WHAT NEXT; opening changes nothing; axe", async ({
  page,
}) => {
  const e = await enquiry("new");
  {
    const { db, close } = connect();
    try {
      await db.insert(uploads).values({
        purpose: "enquiry",
        formKey: crypto.randomUUID(),
        name: "peonies.heic",
        fileKey: `e2e/${stamp}/missing.jpg`,
        thumbKey: `e2e/${stamp}/missing-thumb.jpg`,
        bytes: 1000,
        width: 800,
        height: 600,
        enquiryId: e.id,
      });
    } finally {
      await close();
    }
  }
  await signIn(page, "Della");
  await page.goto(`/admin/enquiries/${e.reference}`);
  await expect(
    page.getByRole("heading", { level: 1, name: e.name }),
  ).toBeVisible();
  await expect(page.getByText("Wedding · sent 4 hours ago")).toBeVisible();
  const asked = page.getByRole("region", { name: "What they asked for" });
  for (const [label, value] of [
    ["Date", "20 June 2027 · flexible"],
    ["Where", "West Lothian · Hopetoun House, EH30 9SL"],
    ["Dietary", "No nuts"],
    ["Prefers", "A phone call"],
    ["Reference", e.reference],
  ])
    await expect(
      asked.getByText(value, { exact: label !== "Date" }),
    ).toBeVisible();
  await expect(asked.getByText(/^That day: \d+ of \d+ booked$/)).toBeVisible();
  await expect(asked.getByRole("link", { name: e.email! })).toHaveAttribute(
    "href",
    `mailto:${e.email}`,
  );
  await expect(
    asked.getByRole("link", { name: "07700 900123" }),
  ).toHaveAttribute("href", "tel:+447700900123");
  await expect(
    asked.getByText("Three tiers, ivory buttercream, sugar peonies."),
  ).toBeVisible();
  await expect(asked.getByText("1 photo attached")).toBeVisible();
  await expect(
    asked.getByRole("link", { name: "Download peonies.heic" }),
  ).toHaveAttribute("download", "peonies.jpg");

  const next = page.getByRole("region", { name: "What next" });
  await expect(
    next.getByRole("link", { name: "Reply by email" }),
  ).toHaveAttribute(
    "href",
    `mailto:${e.email}?subject=Your%20cake%20enquiry%20%E2%80%94%20${e.reference}`,
  );
  await expect(
    next.getByRole("button", { name: "Close this enquiry" }),
  ).toBeVisible();
  expect(await status(e.reference)).toBe("new");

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
});

test.describe("changes (shared data: desktop only, serial)", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "desktop", "Shared data: one viewport");
  });

  test("Reply by email makes it Replied; Close asks, then Reopen goes back", async ({
    page,
  }) => {
    const e = await enquiry("new");
    await signIn(page, "Dora");
    await page.goto(`/admin/enquiries/${e.reference}`);
    const next = page.getByRole("region", { name: "What next" });
    // The mail app is the browser's business; the press itself marks it Replied.
    await page.route("mailto:*", (r) => r.abort());
    await next
      .getByRole("link", { name: "Reply by email" })
      .evaluate((a: HTMLAnchorElement) => {
        a.addEventListener("click", (ev) => ev.preventDefault(), {
          once: true,
        });
        a.click();
      });
    await expect(page.getByText("Replied", { exact: true })).toBeVisible();
    expect(await status(e.reference)).toBe("replied");

    await next.getByRole("button", { name: "Close this enquiry" }).click();
    const dialog = page.getByRole("dialog", {
      name: "Close this enquiry? Nothing is sent to Mairi.",
    });
    await expect(dialog).toBeVisible();
    await settled(page);
    const results = await new AxeBuilder({ page })
      .include("dialog[open]")
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    expect(results.violations).toEqual([]);
    await dialog.getByRole("button", { name: "Keep it" }).click();
    await expect(dialog).toBeHidden();
    expect(await status(e.reference)).toBe("replied");

    await next.getByRole("button", { name: "Close this enquiry" }).click();
    await dialog.getByRole("button", { name: "Close it" }).click();
    await expect(
      next.getByText("Closed — nothing was sent to the customer."),
    ).toBeVisible();
    await expect(
      next.getByText("Reopen puts it back to Replied."),
    ).toBeVisible();
    expect(await status(e.reference)).toBe("closed");

    await next.getByRole("button", { name: "Reopen" }).click();
    await expect(
      next.getByRole("button", { name: "Close this enquiry" }),
    ).toBeVisible();
    expect(await status(e.reference)).toBe("replied");
  });

  test("a change made meanwhile by someone else: who and when, nothing overwritten", async ({
    page,
  }) => {
    const e = await enquiry("new");
    await signIn(page, "Dara");
    await page.goto(`/admin/enquiries/${e.reference}`);
    const { db, close } = connect();
    try {
      await db
        .update(enquiries)
        .set({
          status: "replied",
          version: 2,
          changedBy: "member:Fiona",
          changedAt: new Date(),
        })
        .where(eq(enquiries.id, e.id));
    } finally {
      await close();
    }
    const next = page.getByRole("region", { name: "What next" });
    await next.getByRole("button", { name: "Close this enquiry" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Close it" })
      .click();
    await expect(next.getByRole("alert")).toHaveText(
      /^Fiona changed this at \d{1,2}:\d{2} — here is the new version$/,
    );
    expect(await status(e.reference)).toBe("replied");
  });

  test("Not spam moves it to New and sends the alert and e-mail 6", async ({
    page,
  }) => {
    const e = await enquiry("spam");
    await signIn(page, "Dina");
    await page.goto(`/admin/enquiries/${e.reference}`);
    const next = page.getByRole("region", { name: "What next" });
    await expect(next.getByText(/possible spam/)).toBeVisible();
    await expect(
      next.getByRole("link", { name: "Reply by email" }),
    ).toHaveCount(0);
    await next.getByRole("button", { name: "Not spam" }).click();
    await expect(
      next.getByRole("link", { name: "Reply by email" }),
    ).toBeVisible();
    expect(await status(e.reference)).toBe("new");
    const { db, close } = connect();
    try {
      const sent = await db
        .select({ key: mailSends.key })
        .from(mailSends)
        .where(like(mailSends.key, `%${e.reference}%`));
      expect(sent.map((s) => s.key).sort()).toEqual([
        `alert:enquiry:${e.reference}`,
        `enquiry:${e.reference}:6`,
      ]);
    } finally {
      await close();
    }
  });
});

test("a Helper is sent to Today", async ({ page }) => {
  await signIn(page, "Hilda", "helper");
  await page.goto("/admin/enquiries/BBL-2026-E-0001");
  await expect(page).toHaveURL(/\/admin\/today\?for=owner$/);
});

test("an unknown reference is not found", async ({ page }) => {
  await signIn(page, "Dolly");
  await page.goto("/admin/enquiries/BBL-2026-E-9999");
  await expect(
    page.getByRole("heading", { level: 1, name: "Not found" }),
  ).toBeVisible();
});
