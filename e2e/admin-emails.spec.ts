import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { desc, eq } from "drizzle-orm";
import { connect } from "../src/db/client";
import {
  DEFAULT_YEAR_NOTE,
  updateMailSettings,
} from "../src/db/mail-settings-repo";
import { mailSends } from "../src/db/schema";
import { settled, signIn } from "./admin-helpers";

// Slice 9.7b: Emails (§9.16, §8.1, §11.5) — the thirteen rows with the corrected texts, the switches that save at
// once, the sign-off and the “A year later” note, Send me a test, Where replies go and Sending (desktop). What it
// changes, it puts back.
test.describe.configure({ mode: "serial" });

const axe = async (page: import("@playwright/test").Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
    .violations;

test.afterAll(async () => {
  const { db, close } = connect();
  try {
    await updateMailSettings(db, {
      onTheDay: true,
      signOff: "Linda",
      yearNote: DEFAULT_YEAR_NOTE,
    });
  } finally {
    await close();
  }
});

test("the screen: thirteen rows, the corrected texts, the states; desktop cards only on desktop", async ({
  page,
}, info) => {
  await signIn(page, "Linda");
  await page.goto("/admin/emails");
  await expect(
    page.getByRole("heading", { level: 1, name: "Emails" }),
  ).toBeVisible();
  const rows = page
    .getByRole("list", { name: "Customer e-mails" })
    .getByRole("listitem");
  await expect(rows).toHaveCount(13);
  await expect(rows.nth(0)).toContainText("Order confirmed");
  await expect(rows.nth(0)).toContainText("Always on");
  await expect(rows.nth(6)).toContainText("Images blocked");
  await expect(rows.nth(8)).toContainText("Cancelled");
  await expect(
    page.getByRole("switch", { name: "On the day", exact: true }),
  ).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("switch")).toHaveCount(5);
  await expect(page.getByText(/cannot be switched off here/)).toBeVisible();

  const desktop = info.project.name !== "phone";
  for (const what of [
    page.getByRole("button", { name: "Send me a test" }),
    page.getByRole("heading", { name: "What you can change" }),
    page.getByRole("heading", { name: "Where replies go" }),
    page.getByRole("heading", { name: "Sending" }),
  ])
    await expect(what).toBeVisible({ visible: desktop });
  if (desktop) {
    await expect(
      page.getByText("A customer pays, or you save an order you added"),
    ).toBeVisible();
    await expect(page.getByLabel("Sign-off")).toHaveValue("Linda");
    await expect(
      page
        .getByRole("region", { name: "Where replies go" })
        .getByText("info@bakedbylinda.co.uk"),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Change in Settings" }),
    ).toHaveAttribute("href", "/admin/settings#s-business");
  } else
    await expect(
      page.getByText("A customer pays, or you save an order you added"),
    ).toBeHidden();
  expect(await axe(page)).toEqual([]);
});

test("a switch saves at once: Off, the line, still Off after a reload; back On", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "Shared switches: one viewport");
  await signIn(page, "Linda");
  await page.goto("/admin/emails");
  const sw = page.getByRole("switch", { name: "On the day", exact: true });
  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await expect(sw).toHaveText("Off");
  await expect(
    page.getByText(
      "Saved — no more On the day e-mails until you turn it back on",
    ),
  ).toBeVisible();
  await page.reload();
  await expect(sw).toHaveAttribute("aria-checked", "false");
  expect(await axe(page)).toEqual([]);
  await sw.focus();
  await page.keyboard.press("Space");
  await expect(sw).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("status")).toHaveText("Saved");
});

test("sign-off and note: too long says so; Save keeps them; empty sign-off is allowed", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "Shared texts: one viewport");
  await signIn(page, "Linda");
  await page.goto("/admin/emails");
  const signOff = page.getByLabel("Sign-off");
  await signOff.fill("x".repeat(41));
  await page.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByText(
      "Up to 40 characters — or leave it empty for no sign-off line.",
    ),
  ).toBeVisible();
  await expect(signOff).toHaveAttribute("aria-invalid", "true");
  await signOff.fill("Linda x");
  await page
    .getByLabel("The “a year later” note")
    .fill("Another birthday coming? I would love to help.");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByText("Saved — the next e-mails use it."),
  ).toBeVisible();
  await page.reload();
  await expect(signOff).toHaveValue("Linda x");
  await expect(page.getByLabel("The “a year later” note")).toHaveValue(
    "Another birthday coming? I would love to help.",
  );
  await signOff.fill("");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByText("Saved — the next e-mails use it."),
  ).toBeVisible();
});

test("Send me a test: choose one, it goes to the signed-in person with “[Test] ” and Linda's note", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "Desktop only (§10 Phone parity)");
  const note = `A test note ${Date.now()}`;
  {
    const { db, close } = connect();
    try {
      await updateMailSettings(db, { yearNote: note });
    } finally {
      await close();
    }
  }
  const email = await signIn(page, "Linda");
  await page.goto("/admin/emails");
  await page.getByRole("button", { name: "Send me a test" }).click();
  const dialog = page.getByRole("dialog", { name: "Send me a test" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("radio")).toHaveCount(12);
  await expect(
    dialog.getByRole("radio", { name: "Images blocked" }),
  ).toHaveCount(0);
  await dialog.getByRole("radio", { name: "A year later" }).check();
  await settled(page);
  expect(await axe(page)).toEqual([]);
  await dialog.getByRole("button", { name: "Send the test" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(`Test sent to ${email}`)).toBeVisible();
  const { db, close } = connect();
  try {
    const [m] = await db
      .select()
      .from(mailSends)
      .where(eq(mailSends.to, email))
      .orderBy(desc(mailSends.id))
      .limit(1);
    expect(m.key).toMatch(/^test:5:\d+$/);
    expect(m.status).toBe("sent");
    expect(m.subject).toBe("[Test] Is it nearly that time again?");
    expect(m.stream).toBe("transactional");
    expect(m.text).toContain(note);
  } finally {
    await close();
  }
});
