import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Slice 3.6b: the inscription, Add to your order, “Leave the cake plain?”, “Added to your order” and the 5-cake cap
// (§5.1, §5.8, §10.2). Every test starts without a draft (a new browser context has no bbl_session).
const add = (page: Page) =>
  page.getByRole("button", { name: "Add to your order" });
const field = (page: Page) =>
  page.getByRole("textbox", { name: /Inscription/ });
const sheet = (page: Page) =>
  page.getByRole("dialog", { name: "Leave the cake plain?" });
const added = (page: Page) =>
  page.getByRole("heading", { name: "Added to your order" });

async function addLothian(page: Page, text = "Happy 30th, Mairi") {
  await page.goto("/cakes/the-lothian");
  await field(page).fill(text);
  await add(page).click();
  await expect(added(page)).toBeFocused();
}

test("the inscription: a plain heading, the field and its live counter; the price line says with inscription", async ({
  page,
}) => {
  await page.goto("/cakes/the-lothian");
  // Bohoka 2026-11-01: no preview block and no hint line under the field.
  await expect(page.getByText("How it will look")).toHaveCount(0);
  await expect(page.getByText("Serves 24 · plain")).toBeVisible();
  await field(page).fill("Happy 30th, Mairi");
  await expect(page.getByText("17 / 24")).toBeVisible();
  await expect(page.getByText("Serves 24 · with inscription")).toBeVisible();
});

test("too long or not pipeable: the message under the field, and nothing is added", async ({
  page,
}) => {
  await page.goto("/cakes/the-lothian");
  await field(page).fill("Happy thirtieth birthday Mairi");
  await add(page).click();
  await expect(
    page.getByText(
      "That is a little too long — 24 characters fit on the cake.",
    ),
  ).toBeVisible();
  await expect(field(page)).toBeFocused();
  await expect(added(page)).toHaveCount(0);
  await field(page).fill("Happy 🎂");
  await expect(
    page.getByText(
      "Emoji and symbols cannot be piped — please use letters and numbers.",
    ),
  ).toBeVisible();
  // Corrected, the message goes.
  await field(page).fill("Mum’s day");
  await expect(page.getByText(/cannot be piped/)).toHaveCount(0);
});

test("a required option missing: “Choose a sponge.”, focus on it, nothing added", async ({
  page,
}) => {
  await page.goto("/cakes/bramble-and-cream");
  await field(page).fill("Isla");
  await add(page).click();
  await expect(page.getByText("Choose a sponge.")).toBeVisible();
  await expect(page.getByRole("radio", { name: /Vanilla/ })).toBeFocused();
  await expect(added(page)).toHaveCount(0);
});

test("a missing choice out of sight: the page glides up to it (not a jump), then the focus goes in; reduced motion: at once (Bohoka 2026-12-16)", async ({
  page,
}) => {
  // A short window, so the sponge choice is out of sight once Add is in view at every size.
  const { width } = page.viewportSize()!;
  await page.setViewportSize({ width, height: 520 });
  const run = async () => {
    await page.goto("/cakes/bramble-and-cream");
    await field(page).fill("Isla");
    // Add at the window's bottom edge, the choices above, out of sight.
    await add(page).evaluate((el) => el.scrollIntoView({ block: "end" }));
    const sponge = page.getByRole("radio", { name: /Vanilla/ });
    const startY = await page.evaluate(() => window.scrollY);
    await page.evaluate(() => {
      const w = window as unknown as { ys: number[] };
      w.ys = [];
      const tick = () => {
        w.ys.push(window.scrollY);
        if (w.ys.length < 90) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await add(page).click();
    await expect(page.getByText("Choose a sponge.")).toBeVisible();
    await expect(sponge).toBeFocused();
    await page.waitForTimeout(400);
    const ys = await page.evaluate(
      () => (window as unknown as { ys: number[] }).ys,
    );
    // The choice and its message are in view under the header.
    const box = (await page.getByText("Choose a sponge.").boundingBox())!;
    expect(box.y).toBeGreaterThan(40);
    expect(box.y + box.height).toBeLessThan(520);
    return { startY, ys };
  };
  const { startY, ys } = await run();
  const moving = ys.filter((y) => y < startY - 1);
  const steps = new Set(moving.map((y) => Math.round(y))).size;
  expect(steps).toBeGreaterThan(8); // many frames on the way: a glide
  // Only ever up (a few pixels of give while the messages appear and the page keeps its place).
  for (let i = 1; i < ys.length; i++)
    expect(ys[i]).toBeLessThanOrEqual(ys[i - 1] + 10);
  // No single frame jumps more than a third of the way (a busy test machine drops a few frames).
  const way = startY - ys[ys.length - 1];
  for (let i = 1; i < ys.length; i++)
    expect(ys[i - 1] - ys[i]).toBeLessThan(way / 3);
  // Reduced motion: one step.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const still = await run();
  const between = new Set(
    still.ys.filter((y) => y < still.startY - 1).map((y) => Math.round(y)),
  ).size;
  expect(between).toBeLessThanOrEqual(1);
});

test("empty inscription: “Leave the cake plain?”; Add a message and Esc go back to the field", async ({
  page,
}) => {
  await page.goto("/cakes/the-lothian");
  await add(page).click();
  await expect(sheet(page)).toBeVisible();
  await page.getByRole("button", { name: "Add a message" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(field(page)).toBeFocused();
  await add(page).click();
  await expect(sheet(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(field(page)).toBeFocused();
  await expect(added(page)).toHaveCount(0);
});

test("Yes, keep it plain: added with “no message”; the cookie is httpOnly", async ({
  page,
  context,
}) => {
  await page.goto("/cakes/bramble-and-cream");
  await page.getByText("Chocolate", { exact: true }).click();
  await add(page).click();
  await page.getByRole("button", { name: "Yes, keep it plain" }).click();
  await expect(added(page)).toBeFocused();
  const panel = page.getByRole("region", { name: "Added to your order" });
  await expect(panel).toContainText("Bramble & Cream · serves 24 · no message");
  await expect(panel).toContainText("Sponge: Chocolate");
  await expect(panel).toContainText("£190");
  const cookie = (await context.cookies()).find(
    (c) => c.name === "bbl_session",
  );
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie!.expires - Date.now() / 1000).toBeGreaterThan(6.9 * 86_400);
  await expect(
    panel.getByRole("link", { name: "Add another cake" }),
  ).toHaveAttribute("href", "/cakes");
  await expect(
    panel.getByRole("link", { name: "Continue to date and delivery →" }),
  ).toHaveAttribute("href", "/order/when");
});

test("a second cake joins the same order", async ({ page }) => {
  await addLothian(page);
  await page.goto("/cakes/sugar-peony");
  await field(page).fill("Isla");
  await add(page).click();
  const panel = page.getByRole("region", { name: "Added to your order" });
  await expect(panel.getByRole("listitem")).toHaveCount(2);
  await expect(panel).toContainText(
    "The Lothian · serves 24 · “Happy 30th, Mairi”",
  );
  await expect(panel).toContainText("Sugar Peony · serves 24 · “Isla”");
});

test("with a draft, Continue to date and delivery opens step 2", async ({
  page,
}) => {
  await addLothian(page);
  await page
    .getByRole("link", { name: "Continue to date and delivery →" })
    .click();
  await expect(page).toHaveURL(/\/order\/when$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Name a day.",
  );
});

test("a cake without an inscription: no field, no question, no “plain”", async ({
  page,
}) => {
  await page.goto("/cakes/confetti-drum");
  await expect(field(page)).toHaveCount(0);
  await expect(page.getByText("How it will look")).toHaveCount(0);
  await expect(page.locator("[class*=detail]")).toHaveText("Serves 24");
  await add(page).click();
  await expect(added(page)).toBeFocused();
  await expect(
    page.getByRole("region", { name: "Added to your order" }),
  ).toContainText("Confetti Drum · serves 24");
});

test("the 5-cake cap: the sixth shows the notice, nothing is added, no question first", async ({
  page,
}) => {
  test.slow();
  for (let i = 0; i < 5; i++) await addLothian(page, `Cake ${i + 1}`);
  await page.goto("/cakes/the-lothian");
  await add(page).click(); // empty inscription: the cap comes before the plain question
  await expect(sheet(page)).toHaveCount(0);
  const cap = page.getByRole("region", { name: "Your order" });
  await expect(cap).toContainText("Cakes in this order");
  await expect(cap).toContainText("Five");
  await expect(cap).toContainText("Adding a sixth");
  await expect(cap).toContainText("Five is the most one order can hold.");
  await expect(page.getByText("Nothing extra has been added")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Send an enquiry" }),
  ).toHaveAttribute("href", "/bespoke");
});

test("axe: the form with errors, the sheet and the added panel; screenshots", async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/cakes/bramble-and-cream");
  await add(page).click();
  await expect(page.getByText("Choose a sponge.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByText("Vanilla", { exact: true }).click();
  await add(page).click();
  await expect(sheet(page)).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath(`${testInfo.project.name}_plain.png`),
  });
  await page.getByRole("button", { name: "Yes, keep it plain" }).click();
  await expect(added(page)).toBeFocused();
  // Next puts the head back after the action's answer; axe reads the page once the title is there again.
  await expect(page).toHaveTitle(/Bramble & Cream/);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath(`${testInfo.project.name}_added.png`),
    fullPage: true,
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("the form posts; the plain question comes back; then the cake is added", async ({
    page,
  }) => {
    await page.goto("/cakes/the-lothian");
    await add(page).click();
    await expect(page.getByText("Leave the cake plain?")).toBeVisible();
    await page.getByRole("button", { name: "Yes, keep it plain" }).click();
    await expect(
      page.getByRole("heading", { name: "Added to your order" }),
    ).toBeVisible();
    await expect(
      page.getByText("The Lothian · serves 24 · no message"),
    ).toBeVisible();
  });
});

test("Leave the cake plain?: both buttons are the usual button height at every width (Bohoka 2026-12-11)", async ({
  page,
}) => {
  await page.goto("/cakes/the-lothian");
  await add(page).click();
  await expect(sheet(page)).toBeVisible();
  const height = (name: string) =>
    page
      .getByRole("button", { name })
      .evaluate((el) => (el as HTMLElement).offsetHeight);
  const yes = await height("Yes, keep it plain");
  expect(await height("Add a message")).toBeCloseTo(yes, 0);
  // Like the page's own buttons: 50 on the desktop, × 0.8 on the tablet; across a phone sheet 46 like “Add to your order”.
  const kind = await page
    .locator("dialog[data-overlay]")
    .getAttribute("data-kind");
  if (kind === "sheet")
    expect(yes).toBeCloseTo(
      await add(page).evaluate((el) => (el as HTMLElement).offsetHeight),
      0,
    );
  else expect(yes).toBeGreaterThanOrEqual(40);
});

test("the page stays put: the answer's first button comes where Add was, with and without the plain question (Bohoka 2026-12-16)", async ({
  page,
}) => {
  const place = async () => {
    await add(page).evaluate((el) => el.scrollIntoView({ block: "center" }));
    return (await add(page).boundingBox())!.y;
  };
  // Pressed where it is: Playwright's own click may scroll the button to the top before pressing it.
  const press = async () => {
    const b = (await add(page).boundingBox())!;
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  };
  const continueAt = async () =>
    (await page
      .getByRole("link", { name: "Continue to date and delivery →" })
      .boundingBox())!.y;
  // With a message: no question, the answer at once.
  await page.goto("/cakes/the-lothian");
  await field(page).fill("Happy 30th, Mairi");
  let at = await place();
  await press();
  await expect(added(page)).toBeFocused();
  expect(Math.abs((await continueAt()) - at)).toBeLessThan(2);
  // Plain: the question closes and the answer comes in the same place.
  await page.goto("/cakes/bramble-and-cream");
  await page.getByText("Chocolate", { exact: true }).click();
  at = await place();
  await press();
  await page.getByRole("button", { name: "Yes, keep it plain" }).click();
  await expect(added(page)).toBeFocused();
  await expect(sheet(page)).toHaveCount(0);
  expect(Math.abs((await continueAt()) - at)).toBeLessThan(2);
});
