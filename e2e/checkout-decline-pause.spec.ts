import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { connect } from "../src/db/client";
import { payDeclines } from "../src/db/schema";
import { stepFour } from "./checkout-helpers";

// Slice 10.2b: the pause after declined payments (§10.9 Pay, Proposal). Each test is its own connection.
const octet = () => Math.floor(Math.random() * 254) + 1;
test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({
    "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}`,
  });
});

test("5 declined payments in an hour: step 4 says payments are paused, Pay is off, nothing else changes", async ({
  page,
  context,
}, info) => {
  await stepFour(page);
  const draftId = (await context.cookies()).find(
    (c) => c.name === "bbl_session",
  )!.value;
  const pay = page.getByRole("button", { name: /^Pay £/ });
  const notice = page.getByText(
    /^Payments are paused for this order for an hour — nothing was taken\.( Call me on \+?[\d ]+\.)?$/,
  );
  await expect(notice).toHaveCount(0);

  // Four declines (as the Stripe webhook records them): not yet.
  const { db, close } = connect();
  const tag = `evt_e2e_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const rows = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      eventId: `${tag}_${i}`,
      draftId,
      connection: null,
      at: new Date(),
    }));
  try {
    await db.insert(payDeclines).values(rows(4));
    await page.reload();
    await expect(page.getByRole("button", { name: /^Pay £/ })).toBeVisible();
    await expect(notice).toHaveCount(0);

    await db
      .insert(payDeclines)
      .values({ eventId: `${tag}_5`, draftId, at: new Date() });
    await page.reload();
    await expect(notice).toBeVisible();
    // Read out at once (an urgent notice).
    await expect(page.getByRole("alert").filter({ has: notice })).toBeVisible();
    await expect(pay).toBeDisabled();
    // The order itself stays open: the hold line still shows, the details can still be changed.
    await expect(
      page.getByRole("link", { name: "Change your details" }),
    ).toBeVisible();
    await page.screenshot({
      path: `.shots/10.2b-paused-${info.project.name}.png`,
      fullPage: true,
    });
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toEqual([]);
  } finally {
    await db.delete(payDeclines).where(eq(payDeclines.draftId, draftId));
    await close();
  }
});
