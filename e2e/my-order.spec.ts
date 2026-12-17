import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Slice 4.2c (Bohoka 2026-11-01): the floating “My order” button and its panel.
const myOrder = (page: Page) =>
  page.getByRole("button", { name: /^My order\s*, \d+ cakes?$/ });

async function addLothian(page: Page, text = "Happy 30th") {
  await page.goto("/cakes/the-lothian");
  await page.getByRole("textbox", { name: /Inscription/ }).fill(text);
  await page.getByRole("button", { name: "Add to your order" }).click();
  await expect(
    page.getByRole("heading", { name: "Added to your order" }),
  ).toBeVisible();
}

test("no cake: no button; after Add it shows at once, also on Home; never on the checkout steps", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await expect(myOrder(page)).toHaveCount(0);
  await addLothian(page);
  await expect(myOrder(page)).toHaveAccessibleName(/^My order\s*, 1 cake$/);
  await page.goto("/");
  await expect(myOrder(page)).toBeVisible();
  await page.goto("/order/when");
  await expect(
    page.getByRole("heading", { name: "Name a day." }),
  ).toBeVisible();
  await expect(myOrder(page)).toHaveCount(0);
});

test("the panel lists every cake with its price and the total; Continue goes to step 2", async ({
  page,
}) => {
  await addLothian(page, "First");
  await addLothian(page, "Second");
  await page.goto("/gallery");
  await myOrder(page).click();
  const panel = page.getByRole("dialog", { name: "Your order" });
  await expect(panel.getByText("“First”")).toBeVisible();
  await expect(panel.getByText("“Second”")).toBeVisible();
  await expect(panel).toContainText("£370");
  // Contrast is checked on the settled panel, not halfway through its fade-in.
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running"),
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await panel
    .getByRole("link", { name: "Continue to date and delivery" })
    .click();
  await expect(page).toHaveURL(/order\/when$/);
});

test("Continue: its press plays out first, then the panel closes and the page changes", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "a mouse press");
  await addLothian(page);
  await page.goto("/gallery");
  await myOrder(page).click();
  const panel = page.getByRole("dialog", { name: "Your order" });
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running"),
  );
  const link = panel.getByRole("link", {
    name: "Continue to date and delivery",
  });
  await link.click();
  // Bohoka 2026-12-16 (B): right after the click the press is still playing and the panel is still open.
  const right = await link.evaluate((a) => ({
    pressing: a.getAnimations().some((x) => x.playState === "running"),
    open: !!a.closest("dialog")?.open,
    path: location.pathname,
  }));
  expect(right).toEqual({ pressing: true, open: true, path: "/gallery" });
  await expect(page).toHaveURL(/order\/when$/);
  await expect(panel).toHaveCount(0);
});

test("Remove takes a cake out at once; the last one hides the button", async ({
  page,
}) => {
  await addLothian(page, "One");
  await addLothian(page, "Two");
  await page.goto("/cakes");
  await myOrder(page).click();
  const panel = page.getByRole("dialog", { name: "Your order" });
  await panel
    .getByRole("button", { name: "Remove The Lothian" })
    .first()
    .click();
  await expect(panel.getByText(/“(One|Two)”/)).toHaveCount(1);
  await expect(myOrder(page)).toHaveAccessibleName(/^My order\s*, 1 cake$/);
  await panel.getByRole("button", { name: "Remove The Lothian" }).click();
  await expect(panel).toBeHidden();
  await expect(myOrder(page)).toHaveCount(0);
});

test("Remove: the box swells a touch and fades, then its place closes; reduced motion takes it at once (Bohoka 2026-12-16)", async ({
  page,
}) => {
  await addLothian(page, "One");
  await addLothian(page, "Two");
  await page.goto("/cakes");
  await myOrder(page).click();
  const panel = page.getByRole("dialog", { name: "Your order" });
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running"),
  );
  const first = panel.locator("li[data-line]").first();
  await first.getByRole("button", { name: "Remove The Lothian" }).click();
  // The way out is under way at once, before the order has answered.
  const kinds = await first.evaluate((li) =>
    li
      .getAnimations()
      .flatMap((a) =>
        (a.effect as KeyframeEffect).getKeyframes().flatMap(Object.keys),
      ),
  );
  expect(kinds).toEqual(expect.arrayContaining(["opacity", "transform"]));
  await expect(panel.locator("li[data-line]")).toHaveCount(1);
  await expect(panel.getByText("“Two”")).toBeVisible();
  // Reduced motion: no animation on the last one, it goes as soon as the order answers.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const last = panel.locator("li[data-line]");
  await last.getByRole("button", { name: "Remove The Lothian" }).click();
  expect(await last.evaluate((li) => li.getAnimations().length)).toBe(0);
  await expect(panel).toBeHidden();
});

test("Edit opens the cake in edit mode; Save goes back to step 2", async ({
  page,
}) => {
  await addLothian(page, "Before");
  await page.goto("/faq");
  await myOrder(page).click();
  await page
    .getByRole("dialog", { name: "Your order" })
    .getByRole("link", { name: "Edit The Lothian" })
    .click();
  await expect(page).toHaveURL(/the-lothian\?line=\d+&from=when/);
  await expect(page.getByRole("textbox", { name: /Inscription/ })).toHaveValue(
    "Before",
  );
});

test("at the very bottom the button steps aside, so the footer's last row stays free; it comes back on the way up", async ({
  page,
}) => {
  await addLothian(page);
  await page.goto("/contact");
  await expect(myOrder(page)).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(myOrder(page)).toBeHidden();
  await page.getByRole("button", { name: "Cookie preferences" }).click();
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(myOrder(page)).toBeVisible();
});

test("the phone and tablet menu: the button steps aside while it is open", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "desktop", "the desktop has no menu");
  await addLothian(page);
  await page.goto("/faq");
  await expect(myOrder(page)).toBeVisible();
  await page.locator("[data-menu-button]").click();
  await expect(page.locator("#site-menu")).toHaveAttribute(
    "data-state",
    "open",
  );
  await expect(myOrder(page)).toBeHidden();
  await page.locator("[data-menu-button]").click();
  await expect(page.locator("[data-menu-button]")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(myOrder(page)).toBeVisible();
});

test("each new cake replays the violet pop", async ({ page }) => {
  await addLothian(page, "One");
  await expect(myOrder(page)).toHaveAccessibleName(/^My order\s*, 1 cake$/);
  // Mark the button that shows now, then add a second cake without a full page load.
  await myOrder(page).evaluate((el) => el.setAttribute("data-first", ""));
  await page.getByRole("link", { name: "Add another cake" }).click();
  await expect(page).toHaveURL(/\/cakes$/);
  await page.locator('a[href="/cakes/the-lothian"]').first().click();
  await expect(page).toHaveURL(/the-lothian$/);
  await page.getByRole("textbox", { name: /Inscription/ }).fill("Two");
  await page.getByRole("button", { name: "Add to your order" }).click();
  await expect(myOrder(page)).toHaveAccessibleName(/^My order\s*, 2 cakes$/);
  // Drawn afresh, so its appear animation runs again.
  await expect(myOrder(page)).not.toHaveAttribute("data-first", "");
});

test("touch screens: the order opens as a sheet across the width, floating 12 px off the edges (iPad too)", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    viewport: { width: 1024, height: 1366 },
    hasTouch: true,
    extraHTTPHeaders: { "x-forwarded-for": `10.${Date.now() % 250}.7.7` },
  });
  const page = await ctx.newPage();
  await addLothian(page);
  await page.goto("/faq");
  await myOrder(page).tap();
  const sheet = page.getByRole("dialog", { name: "Your order" });
  await expect(sheet).toHaveAttribute("data-kind", "sheet");
  const panel = await sheet.locator("> div").nth(1).boundingBox();
  expect(Math.round(panel!.width)).toBe(1024 - 24); // floating sheet (Bohoka 2026-12-13)
  await ctx.close();
});

test("each cake sits in its own white box with the soft shadow, no rule between them (Bohoka 2026-12-11)", async ({
  page,
}) => {
  await addLothian(page, "First");
  await addLothian(page, "Second");
  await page.goto("/gallery");
  await myOrder(page).click();
  const panel = page.getByRole("dialog", { name: "Your order" });
  const lines = panel.getByRole("listitem");
  await expect(lines).toHaveCount(2);
  for (const line of await lines.all()) {
    const s = await line.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        edge: cs.borderTopWidth,
        shadow: cs.boxShadow,
        fill: cs.backgroundColor,
        radius: cs.borderTopLeftRadius,
      };
    });
    expect(s.edge).toBe("0px");
    expect(s.shadow).toContain("16px");
    expect(s.fill).toBe("rgb(255, 255, 255)");
    expect(s.radius).toBe("10px");
  }
  // Measured in one go from the layout, not the screen: the panel may still be rising.
  const gap = await panel.evaluate((el) => {
    const [a, b] = el.querySelectorAll<HTMLElement>("li");
    return b.offsetTop - (a.offsetTop + a.offsetHeight);
  });
  expect(Math.round(gap)).toBe(12);
});

test("the list scrolls without a scroll bar (Bohoka 2026-12-16)", async ({
  page,
}) => {
  await addLothian(page, "One");
  await page.goto("/cakes");
  await myOrder(page).click();
  const list = page.getByRole("dialog", { name: "Your order" }).locator("ul");
  await expect(list).toHaveCSS("scrollbar-width", "none");
  // Chromium and WebKit draw their own bar unless it is hidden by the pseudo-element too: no room is taken by one.
  expect(
    await list.evaluate((el: HTMLElement) => el.offsetWidth - el.clientWidth),
  ).toBe(0);
});

test("a list that scrolls shows a part of the next cake at its foot, so it is clear there is more (Bohoka 2026-12-16)", async ({
  page,
}) => {
  test.slow();
  for (let i = 1; i <= 5; i++) await addLothian(page, `Cake ${i}`);
  await page.goto("/cakes");
  await myOrder(page).click();
  const list = page.getByRole("dialog", { name: "Your order" }).locator("ul");
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running"),
  );
  const cut = await list.evaluate((ul: HTMLElement) => {
    const bottom = ul.getBoundingClientRect().bottom;
    const boxes = [...ul.children].map((li) => li.getBoundingClientRect());
    const half = boxes.find((r) => r.top < bottom && r.bottom > bottom);
    return {
      scrolls: ul.scrollHeight > ul.clientHeight + 1,
      more: ul.hasAttribute("data-more"),
      shown: half ? (bottom - half.top) / half.height : null,
    };
  });
  if (!cut.scrolls) return; // everything fits (a tall screen): nothing to hint at
  expect(cut.more).toBe(true);
  // A part of the next box shows: not none, not most of it.
  expect(cut.shown).not.toBeNull();
  expect(cut.shown!).toBeGreaterThan(0.15);
  expect(cut.shown!).toBeLessThan(0.5);
  // Scrolled to the end, the foot no longer fades.
  await list.evaluate((ul) => ul.scrollTo(0, ul.scrollHeight));
  await expect(list).toHaveAttribute("data-end", "");
});

test("on a phone a finger on the cakes scrolls them; only the top strip with the grey line moves the sheet (Bohoka 2026-12-17)", async ({
  browser,
}) => {
  test.slow();
  const ctx = await browser.newContext({
    viewport: { width: 402, height: 902 },
    hasTouch: true,
    isMobile: true,
    extraHTTPHeaders: { "x-forwarded-for": `10.${Date.now() % 250}.8.8` },
  });
  const page = await ctx.newPage();
  for (let i = 1; i <= 5; i++) await addLothian(page, `Cake ${i}`);
  await page.goto("/faq");
  await myOrder(page).tap();
  const sheet = page.getByRole("dialog", { name: "Your order" });
  await expect(sheet).toHaveAttribute("data-kind", "sheet");
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running"),
  );
  const list = sheet.locator("ul");
  const panel = sheet.locator("> div").nth(1);
  expect(
    await list.evaluate((ul) => ul.scrollHeight > ul.clientHeight + 1),
  ).toBe(true);

  const cdp = await ctx.newCDPSession(page);
  const swipe = async (x: number, from: number, to: number) => {
    const point = (y: number) => [{ x, y, id: 1 }];
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: point(from),
    });
    for (let i = 1; i <= 12; i++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: point(from + ((to - from) * i) / 12),
      });
    }
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  };

  // Up on the cakes: the list scrolls, the sheet stays where it is.
  const box = (await list.boundingBox())!;
  const transforms: string[] = [];
  await panel.evaluate((el) => {
    const seen: string[] = [];
    (window as unknown as { seen: string[] }).seen = seen;
    new MutationObserver(() => seen.push(el.style.transform)).observe(el, {
      attributes: true,
      attributeFilter: ["style"],
    });
  });
  await swipe(box.x + box.width / 2, box.y + box.height - 20, box.y + 20);
  await expect
    .poll(() => list.evaluate((ul) => ul.scrollTop))
    .toBeGreaterThan(40);
  transforms.push(
    ...(await page.evaluate(
      () => (window as unknown as { seen: string[] }).seen,
    )),
  );
  expect(transforms.filter((t) => t && t !== "none")).toEqual([]);

  // Down on the cakes: the list scrolls back; the sheet does not follow the finger and stays open.
  await swipe(box.x + box.width / 2, box.y + 20, box.y + box.height - 20);
  await expect.poll(() => list.evaluate((ul) => ul.scrollTop)).toBe(0);
  expect(
    await page.evaluate(() => (window as unknown as { seen: string[] }).seen),
  ).toEqual(transforms);
  await expect(sheet).toBeVisible();

  // Down from the top strip: the sheet follows and closes.
  const top = (await panel.boundingBox())!;
  await swipe(top.x + top.width / 2, top.y + 12, top.y + 12 + top.height * 0.6);
  await expect(sheet).toBeHidden();
  await ctx.close();
});
