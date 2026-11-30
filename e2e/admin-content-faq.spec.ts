import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { like } from "drizzle-orm";
import { connect } from "../src/db/client";
import { faqQuestions } from "../src/db/schema";
import { signIn } from "./admin-helpers";

// Slice 9.4a: Content (§9.12) — the FAQ under its headings with ⠿, Add a question (the answer editor with business
// details as chips and links), Edit, Delete this question; the legal pages listed with their dates.
const tag = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
// A run that fails halfway leaves no question behind.
test.afterAll(async () => {
  const { db, close } = connect();
  try {
    await db
      .delete(faqQuestions)
      .where(like(faqQuestions.question, `Zz % ${tag}?`));
  } finally {
    await close();
  }
});

const axe = async (page: import("@playwright/test").Page) =>
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);

test("the Content screen: FAQ by heading, the 8 policy pages", async ({
  page,
}) => {
  await signIn(page, "Linda");
  await page.goto("/admin/content");
  await expect(
    page.getByRole("heading", { level: 1, name: "Content" }),
  ).toBeVisible();
  await expect(
    page.getByText(/^\d+ questions? · 8 policy pages · 2 page photos$/),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ordering" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Edit Terms and conditions" }),
  ).toBeVisible();
  await expect(page.getByText(/^updated \d+ \w+ \d{4}$/).first()).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Add a question" }),
  ).toBeVisible();
  await axe(page);
});

test("Add a question with a business detail and a link; it is on the FAQ page; edit; move; delete", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "the FAQ is shared: one viewport");
  test.setTimeout(90_000);
  const question = `Zz Can I visit the kitchen ${tag}?`;
  await signIn(page, "Linda");
  await page.goto("/admin/content");
  await page.getByRole("link", { name: "Add a question" }).click();
  await expect(
    page.getByRole("heading", { name: "Add a question" }),
  ).toBeVisible();
  await expect(page.getByLabel("Question", { exact: true })).toHaveValue("");

  // Empty: the words say what to do.
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByText("Type the question — up to 140 characters."),
  ).toBeVisible();
  await expect(page.getByText("Choose where it goes.")).toBeVisible();
  await expect(
    page.getByText("Write the answer — up to 2,000 characters."),
  ).toBeVisible();

  await page.getByLabel("Question", { exact: true }).fill(question);
  await page.getByLabel("Where it goes").selectOption("kitchen");
  const answer = page.getByRole("textbox", { name: "Answer" });
  await answer.click();
  await page.keyboard.type("Not inside — it is my home in ");
  await page.getByLabel("Insert a business detail").selectOption("town");
  await expect(answer.locator("[data-placeholder=town]")).toHaveText("town");
  await page.keyboard.type(". Read about collection");
  // Select “collection” and make it a link.
  for (let i = 0; i < "collection".length; i++)
    await page.keyboard.press("Shift+ArrowLeft");
  await page.getByRole("button", { name: "Link", exact: true }).click();
  await page.getByLabel("Link to").fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Add the link" }).click();
  await expect(
    page.getByText(
      "A page of the site (/delivery), a place on the page (#cookies), or an https://, mailto: or tel: link.",
    ),
  ).toBeVisible();
  await page.getByLabel("Link to").fill("/delivery-and-collection");
  await page.getByRole("button", { name: "Add the link" }).click();
  await expect(answer.locator("a")).toHaveText("collection");
  await axe(page);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/content\?saved=1$/);
  await expect(
    page.getByText("Saved — it is on the FAQ page now."),
  ).toBeVisible();

  // On the FAQ page: the town filled in, the link working.
  await page.goto("/faq");
  await page.getByText(question, { exact: true }).click();
  const panel = page.locator("details", { has: page.getByText(question) });
  await expect(panel).toContainText("it is my home in Winchburgh.");
  await expect(panel.getByRole("link", { name: "collection" })).toHaveAttribute(
    "href",
    "/delivery-and-collection",
  );

  // Move it up one with the keyboard (About the kitchen).
  await page.goto("/admin/content");
  const handle = page.getByRole("button", { name: `Move ${question}` });
  const kitchen = page.locator("section", {
    has: page.getByRole("heading", { name: "About the kitchen" }),
  });
  const names = () => kitchen.locator("li > span").allInnerTexts();
  await expect(handle).toBeVisible();
  const before = await names();
  expect(before).toContain(question);
  await handle.focus();
  await page.keyboard.press("ArrowUp");
  await expect(handle).toBeFocused();
  await expect.poll(names).not.toEqual(before);
  await expect(
    page.getByRole("status").filter({ hasText: "Order saved." }),
  ).toHaveCount(1);
  await page.reload();
  await expect(handle).toBeVisible();
  expect((await names()).indexOf(question)).toBe(before.indexOf(question) - 1);

  // Edit, then Delete this question.
  await page.getByRole("link", { name: `Edit “${question}”` }).click();
  await expect(page.getByLabel("Question", { exact: true })).toHaveValue(
    question,
  );
  await expect(
    page
      .getByRole("textbox", { name: "Answer" })
      .locator("[data-placeholder=town]"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Delete this question" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete this question?" });
  await expect(dialog).toContainText("It leaves the FAQ page now.");
  await dialog.getByRole("button", { name: "Delete it" }).click();
  await expect(page).toHaveURL(/\/admin\/content\?deleted=1$/);
  await expect(page.getByText(question)).toHaveCount(0);
  await page.goto("/faq");
  await expect(page.getByText(question)).toHaveCount(0);
});
