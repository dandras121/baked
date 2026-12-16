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
    panel.getByRole("link", { name: "Continue to date and delivery" }),
  ).toHaveAttribute("href", "/order/when");
});

test("a second cake joins the same order", async ({ page }) => {
  await addLothian(page);
  await page.goto("/cakes/sugar-peony");
  await field(page).fill("Isla");
  await add(page).click();
  // The card shows the cake just added; the whole order is behind “My order” (Bohoka 2026-12-16: „letisztult”).
  const panel = page.getByRole("region", { name: "Added to your order" });
  await expect(panel).toContainText("Sugar Peony · serves 24 · “Isla”");
  await expect(panel).not.toContainText("The Lothian");
  await expect(
    page.getByRole("button", { name: /^My order\s*, 2 cakes$/ }),
  ).toBeVisible();
});

test("with a draft, Continue to date and delivery opens step 2", async ({
  page,
}) => {
  await addLothian(page);
  await page
    .getByRole("link", { name: "Continue to date and delivery" })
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
  // “Adding” gives way to a cross, not a tick: nothing went in (Bohoka 2026-12-16).
  const done = page.locator("button[data-done]");
  await expect(done).toHaveAccessibleName("Not added");
  await expect(done.locator('svg[data-mark="cross"]')).toHaveCount(1);
  const cap = page.getByRole("region", { name: "Your order is full" });
  await expect(cap).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Your order is full" }),
  ).toBeFocused();
  await expect(cap).toContainText(
    "Five is the most one order can hold, so this cake hasn't been added.",
  );
  await expect(cap).toContainText("Nothing is charged yet.");
  // The mascot with crosses for eyes: nothing was added (Bohoka 2026-12-16).
  await expect(cap.locator("[data-peek]")).toHaveAttribute(
    "src",
    /logo-mark-x-peek/,
  );
  await expect(cap.getByRole("link", { name: /enquiry/i })).toHaveCount(0);
  await cap
    .getByRole("link", { name: "Continue to date and delivery" })
    .click();
  await expect(page).toHaveURL(/\/order\/when$/);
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
  // Measured with the pointer away: under it, the button would wear its hover lift (ANIM-07).
  const continueAt = async () => {
    await page.mouse.move(1, 1);
    return (await page
      .getByRole("link", { name: "Continue to date and delivery" })
      .boundingBox())!.y;
  };
  // With a message: no question, the answer at once.
  await page.goto("/cakes/the-lothian");
  await field(page).fill("Happy 30th, Mairi");
  let at = await place();
  await press();
  await expect(added(page)).toBeFocused();
  // After the way out and the close-up, the card's first button rests where Add was.
  await expect
    .poll(async () => Math.abs((await continueAt()) - at), { timeout: 3000 })
    .toBeLessThan(3);
  // Plain: the question closes and the answer comes in the same place.
  await page.goto("/cakes/bramble-and-cream");
  await page.getByText("Chocolate", { exact: true }).click();
  at = await place();
  await press();
  await page.getByRole("button", { name: "Yes, keep it plain" }).click();
  await expect(added(page)).toBeFocused();
  await expect(sheet(page)).toHaveCount(0);
  await expect
    .poll(async () => Math.abs((await continueAt()) - at), { timeout: 3000 })
    .toBeLessThan(3);
});

test("Added (Bohoka 2026-12-16): the form leaves the lowest block first, the card pops up with the peeking mascot, all within 2 s, and the page never jumps", async ({
  page,
}) => {
  await page.goto("/cakes/the-lothian");
  await field(page).fill("Happy 30th, Mairi");
  await add(page).evaluate((el) => el.scrollIntoView({ block: "center" }));
  const b = (await add(page).boundingBox())!;
  // Watch every frame: when each block of the form starts to fade, the page's scroll, and when all is still again.
  await page.evaluate(() => {
    const w = window as unknown as { seen: Record<string, number> };
    w.seen = {};
    const form = document.querySelector("form")!;
    const blocks = [...form.children].filter(
      (el) => el.getClientRects().length > 0,
    );
    const t0 = performance.now();
    const look = () => {
      const t = performance.now() - t0;
      blocks.forEach((el, i) => {
        if (w.seen[`b${i}`] === undefined && el.getAnimations().length)
          w.seen[`b${i}`] = t;
      });
      const card = document.querySelector("[data-added-card]");
      if (
        w.seen.out === undefined &&
        blocks.some((el) => el.getAnimations().length)
      )
        w.seen.out = t;
      if (
        w.seen.out !== undefined &&
        card &&
        getComputedStyle(card).opacity === "1" &&
        !document
          .querySelector("[data-added-card]")!
          .closest("div")!
          .parentElement!.getAnimations({ subtree: true }).length
      ) {
        w.seen.still = t;
        return;
      }
      if (t < 6000) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await expect(added(page)).toBeFocused();
  const seen = await page
    .waitForFunction(
      () => (window as unknown as { seen: Record<string, number> }).seen.still,
    )
    .then(() =>
      page.evaluate(
        () => (window as unknown as { seen: Record<string, number> }).seen,
      ),
    );
  // The lowest block leaves first, the top one last.
  const starts = Object.keys(seen)
    .filter((k) => /^b\d+$/.test(k))
    .sort((x, y) => Number(x.slice(1)) - Number(y.slice(1)))
    .map((k) => seen[k]);
  expect(starts.length).toBeGreaterThan(2);
  expect(starts.at(-1)!).toBeLessThanOrEqual(starts[0]);
  // The tick's turn (0.56 s, the blocks wait for it), then the way out, the close-up, the pop and the peek: about
  // 1.6 s, under 2 s even with this frame-by-frame watch's own lag (≈ 0.3 s under load).
  expect(seen.still - seen.out).toBeLessThan(560 + 2000 + 300);
  // The mascot is decoration, inside the card's clip; its first button rests where Add was.
  const card = page.locator("[data-added-card]");
  await expect(card.locator("[data-peek]")).toHaveAttribute("alt", "");
  await page.mouse.move(1, 1); // the button under the pointer wears its hover lift (ANIM-07)
  const go = card.getByRole("link", { name: "Continue to date and delivery" });
  await expect
    .poll(async () => Math.abs((await go.boundingBox())!.y - b.y))
    .toBeLessThan(3);
});

test("Added with reduced motion: the card is there at once, nothing moves", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/cakes/the-lothian");
  await field(page).fill("Happy 30th, Mairi");
  await add(page).click();
  await expect(added(page)).toBeFocused();
  const card = page.locator("[data-added-card]");
  expect(
    await card.evaluate((el) => ({
      opacity: getComputedStyle(el).opacity,
      moving: el.getAnimations({ subtree: true }).length,
    })),
  ).toEqual({ opacity: "1", moving: 0 });
  await expect(page.locator("form")).toBeHidden();
});

test("Added: “Adding” turns into a tick on the button before the form leaves; “My order” reads “Added to” while it is big (Bohoka 2026-12-16)", async ({
  page,
}) => {
  await page.goto("/cakes/the-lothian");
  await field(page).fill("Happy 30th, Mairi");
  await add(page).click();
  // The button keeps its place and shows the tick, named “Added”, while the card is still to come.
  const ticked = page.locator("button[data-done]");
  await expect(ticked).toBeVisible();
  await expect(ticked).toHaveAccessibleName("Added");
  await expect(ticked.locator("svg")).toBeVisible();
  // The violet pop of “My order” says “Added to”, and the screen reader still hears “My order, 1 cake”.
  const myOrder = page.getByRole("button", { name: /^My order\s*, 1 cake$/ });
  expect(
    await myOrder.evaluate((el) => [
      el.hasAttribute("data-added"),
      getComputedStyle(el, "::after").content,
    ]),
  ).toEqual([true, '"Added to" / ""']);
  await expect(added(page)).toBeFocused();
  // Once the pop is over it is plain “My order” again, and it does not pop a second time.
  await expect(myOrder).not.toHaveAttribute("data-added");
  await page.waitForTimeout(200);
  expect(
    await myOrder.evaluate(
      (el) =>
        el.getAnimations({ subtree: true }).filter((a) => "animationName" in a)
          .length,
    ),
  ).toBe(0);
});
