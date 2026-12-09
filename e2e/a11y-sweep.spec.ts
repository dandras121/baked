import { expect, test, type Locator, type Page } from "@playwright/test";

// Slice 10.4a: the accessibility and motion acceptance sweeps (§10.13, ANIMATIONS §1.4 and §9).
const PUBLIC = [
  "/",
  "/cakes",
  "/cakes/the-lothian",
  "/bespoke",
  "/gallery",
  "/about",
  "/faq",
  "/contact",
  "/find-my-order",
  "/complaints",
  "/terms",
  "/privacy",
  "/cookies",
  "/delivery-and-collection",
  "/cancellations",
  "/accessibility",
  "/allergens",
  "/no-such-page",
];

const octet = () => Math.floor(Math.random() * 254) + 1;

/** Scrolls the whole page in screen-high steps, so every in-view motion has its chance to start. */
async function scrollThrough(page: Page) {
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.8;
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
}

test("reduced motion: on every public page nothing moves — no running animation or transition, no playing video, no smooth scrolling", async ({
  page,
}) => {
  test.setTimeout(240_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const found: Record<string, string[]> = {};
  for (const path of PUBLIC) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await scrollThrough(page);
    // A pressable under the pointer and a field with focus: no scaling either (ANIM-05, ANIM-07).
    const button = page.locator("main a, main button").first();
    if (await button.isVisible().catch(() => false)) await button.hover();
    await page.waitForTimeout(150);
    const moving = await page.evaluate(() => {
      const out: string[] = [];
      for (const a of document.getAnimations()) {
        const t = a.effect?.getComputedTiming();
        if (a.playState === "running" && Number(t?.duration ?? 0) > 0) {
          const el = (a.effect as KeyframeEffect | null)
            ?.target as HTMLElement | null;
          out.push(
            `${(a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty ?? "script"} on ${el?.className || el?.tagName}`,
          );
        }
      }
      for (const v of document.querySelectorAll("video"))
        if (!v.paused) out.push(`video ${v.currentSrc}`);
      if (
        getComputedStyle(document.documentElement).scrollBehavior === "smooth"
      )
        out.push("smooth scrolling");
      return out;
    });
    if (moving.length) found[path] = moving;
  }
  expect(found).toEqual({});
});

test("reflow: at 320 px wide (400 % zoom of a 1280 px screen) no public page scrolls sideways", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "phone", "one narrow size");
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 320, height: 640 });
  const wide: Record<string, number> = {};
  for (const path of PUBLIC) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const w = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    if (w > 1) wide[path] = w;
  }
  expect(wide).toEqual({});
});

/** Presses Tab (at most 150 times) until `target` has the focus; fails if it never does. */
async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 150; i++) {
    await page.keyboard.press("Tab");
    if (
      await target
        .evaluate((el) => el === document.activeElement)
        .catch(() => false)
    )
      return;
  }
  throw new Error(`Tab never reached ${target}`);
}

/** Tab into a radio group, then arrow keys until `target` is chosen. */
async function chooseRadio(page: Page, group: Locator, target: Locator) {
  await tabTo(page, group);
  for (let i = 0; i < 8 && !(await target.isChecked()); i++)
    await page.keyboard.press("ArrowDown");
  await expect(target).toBeChecked();
}

test("keyboard only: a whole order from the cake page to Pay, without the mouse", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "a keyboard: desktop");
  test.setTimeout(120_000);
  await page.setExtraHTTPHeaders({
    "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}`,
  });
  await page.goto("/cakes/the-lothian");
  // The cookie choice first, as a visitor meets it.
  const essential = page.getByRole("button", { name: "Essential only" });
  if (await essential.isVisible().catch(() => false)) {
    await tabTo(page, essential);
    await page.keyboard.press("Enter");
    await expect(essential).toBeHidden();
  }
  await tabTo(page, page.getByRole("textbox", { name: /Inscription/ }));
  await page.keyboard.type("Happy 30th");
  await tabTo(page, page.getByRole("button", { name: "Add to your order" }));
  await page.keyboard.press("Enter");
  const next = page.getByRole("link", {
    name: "Continue to date and delivery →",
  });
  await expect(next).toBeVisible();
  await tabTo(page, next);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/order\/when$/);

  // Step 2: a later month, a free day, delivery with its address and window.
  const month = page.getByRole("button", { name: "Next month" });
  await tabTo(page, month);
  for (let i = 0; i < 3 + Math.floor(Math.random() * 6); i++)
    await page.keyboard.press("Enter");
  // The month's days are one radio group: Tab lands on a free day, Enter picks it.
  await tabTo(page, page.getByRole("radio", { name: /, available$/ }).first());
  await page.keyboard.press("Enter");
  await expect(page.locator("label[data-state=selected]")).toHaveCount(1);
  const delivered = page.getByRole("radio", { name: /Delivered to you/ });
  await chooseRadio(
    page,
    page.getByRole("radio", { name: /Delivered to you|Collect/ }).first(),
    delivered,
  );
  for (const [name, value] of [
    ["Address", "48 Preston Road"],
    ["Town", "Linlithgow"],
    ["Postcode", "eh49 6hh"],
  ]) {
    await tabTo(page, page.getByRole("textbox", { name, exact: true }));
    await page.keyboard.type(value);
  }
  const morning = page.getByRole("radio", { name: /^Morning/ });
  await chooseRadio(
    page,
    page.getByRole("radio", { name: /^(Morning|Afternoon|Evening)/ }).first(),
    morning,
  );
  await tabTo(
    page,
    page.getByRole("button", {
      name: /^(Continue to your details|Your details)$/,
    }),
  );
  await page.keyboard.press("Enter");
  const chip = page
    .getByRole("group", { name: "Free dates" })
    .getByRole("button")
    .first();
  await expect(page.getByText(/is held for/).or(chip)).toBeVisible();
  if (await chip.isVisible()) {
    await tabTo(page, chip);
    await page.keyboard.press("Enter");
  }
  await expect(page).toHaveURL(/\/order\/details$/);

  // Step 3: the details and the terms.
  for (const [name, value] of [
    ["Your name", "Mairi Sinclair"],
    ["Email", "mairi@example.co.uk"],
    ["Phone", "07700 900 000"],
  ]) {
    await tabTo(page, page.getByRole("textbox", { name, exact: true }));
    await page.keyboard.type(value);
  }
  const terms = page.getByRole("checkbox", { name: /I have read and agree/ });
  await tabTo(page, terms);
  await page.keyboard.press("Space");
  await expect(terms).toBeChecked();
  await tabTo(page, page.getByRole("button", { name: "Continue to payment" }));
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/order\/pay$/);

  // Step 4: the review is reachable, and Pay is the next stop after the payment block.
  await tabTo(page, page.getByRole("link", { name: "Change your details" }));
  await expect(page.getByRole("button", { name: /^Pay £/ })).toBeVisible();
});
