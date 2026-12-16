import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Slice 3.2: the full range (§4.2). The seed holds the 14 cakes of the sample catalogue (3.1).
const cards = (page: Page) =>
  page.locator(
    "[role=list][aria-label=Designs] > [role=listitem]:not([data-hidden])",
  );
const names = (page: Page) => cards(page).locator("h3");
const pill = (page: Page, name: string) =>
  page
    .getByRole("group", { name: "Occasion" })
    .getByRole("button", { name, exact: true });
const more = (page: Page) =>
  page.getByRole("link", { name: /^Show the next \d+$/ });

test("title, the pills that have cakes, 12 cards in Linda's order, Showing 12 of 14", async ({
  page,
}) => {
  await page.goto("/cakes");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    /Browse\s*my recipes\./,
  );
  await expect(page).toHaveTitle(/^The full range — Baked by Linda$/);
  await expect(
    page.getByRole("group", { name: "Occasion" }).getByRole("button"),
  ).toHaveText([
    "All designs",
    "Birthdays",
    "Kids’ parties",
    "Weddings",
    "Corporate",
  ]);
  await expect(pill(page, "All designs")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(cards(page)).toHaveCount(12);
  await expect(names(page).first()).toHaveText("The Lothian");
  await expect(names(page).nth(11)).toHaveText("Midnight Berry");
  await expect(page.getByText("Showing 12 of 14")).toBeVisible();
  await expect(cards(page).first()).toContainText("From £185");
  // The six (desktop / tablet) or three (phone) placeholder slots are decorative.
  expect(
    await page.locator("header [aria-hidden][data-slot]:visible").count(),
  ).toBe(page.viewportSize()!.width < 768 ? 3 : 6);
});

test("columns: 2 on the phone and the tablet, 3 on desktop; no sideways scroll", async ({
  page,
}) => {
  await page.goto("/cakes");
  const ys = await cards(page).evaluateAll((els) =>
    els.slice(0, 3).map((el) => Math.round(el.getBoundingClientRect().top)),
  );
  // Tablet: two in a row, each the desktop card (Bohoka 2026-12-10).
  expect(ys.filter((y) => y === ys[0]).length).toBe(
    page.viewportSize()!.width < 1120 ? 2 : 3,
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("tablet: the pills and the search as on the desktop, at their 1280 size (Bohoka 2026-12-10)", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "tablet", "the tablet");
  await page.goto("/cakes");
  const pill = (await page
    .getByRole("button", { name: "All designs" })
    .boundingBox())!;
  expect(pill.height).toBeCloseTo(40, 0);
  const search = page.getByRole("searchbox");
  expect(await search.evaluate((el) => getComputedStyle(el).fontSize)).toBe(
    "16px",
  );
  const box = (await search.evaluate((el) => {
    const r = el.closest("form")!.getBoundingClientRect();
    return { width: r.width };
  }))!;
  expect(box.width).toBeCloseTo(680, 0);
});

test("a pill filters in place and keeps ?occasion=; the count follows; All designs resets", async ({
  page,
}) => {
  await page.goto("/cakes");
  await pill(page, "Weddings").click();
  await expect(page).toHaveURL(/\/cakes\?occasion=weddings$/);
  await expect(pill(page, "Weddings")).toHaveAttribute("aria-pressed", "true");
  await expect(names(page)).toHaveText([
    "The Lothian",
    "Sugar Peony",
    "Almond & Rose",
    "Buttercream Bloom",
    "Tartan Ribbon",
    "Lemon & Elderflower",
    "Highland Heather",
  ]);
  await expect(page.getByText("Seven designs")).toBeVisible();
  await expect(more(page)).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Or start a bespoke enquiry →" }),
  ).toHaveAttribute("href", "/bespoke");
  await pill(page, "All designs").click();
  await expect(page).toHaveURL(/\/cakes$/);
  await expect(cards(page)).toHaveCount(12);
});

test("Show the next 2: the rest rise in, focus on the first new card, ?shown=24, then the button goes", async ({
  page,
}) => {
  await page.goto("/cakes");
  await more(page).scrollIntoViewIfNeeded();
  await expect(more(page)).toHaveText("Show the next 2");
  await more(page).click();
  await expect(cards(page)).toHaveCount(14);
  await expect(page).toHaveURL(/\/cakes\?shown=24$/);
  await expect(page.getByText("Showing 14 of 14")).toBeVisible();
  await expect(more(page)).toHaveCount(0);
  await expect(
    cards(page)
      .nth(12)
      .getByRole("link", { name: "Highland Heather", exact: true }),
  ).toBeFocused();
  // Read from CSS: the rise lets go of the card once it ends (fill backwards), so it may be over already.
  const anim = await cards(page)
    .nth(13)
    .evaluate((el) => {
      const cs = getComputedStyle(el);
      return [
        cs.animationName !== "none",
        cs.animationDuration,
        cs.animationDelay,
      ];
    });
  expect(anim).toEqual([true, "0.24s", "0.04s"]);
});

test("a shared address opens with its occasion and pages; Back from a cake page returns to it", async ({
  page,
}) => {
  await page.goto("/cakes?occasion=birthdays&shown=24");
  await expect(pill(page, "Birthdays")).toHaveAttribute("aria-pressed", "true");
  const count = await cards(page).count();
  expect(count).toBeGreaterThan(0);
  // The phone card is a link as a whole, with no View (Bohoka 2026-12-10).
  await cards(page)
    .first()
    .getByRole("link", { name: /^View|^The Lothian$/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/cakes\/the-lothian$/);
  await page.goBack();
  await expect(page).toHaveURL(/occasion=birthdays/);
  await expect(pill(page, "Birthdays")).toHaveAttribute("aria-pressed", "true");
  await expect(cards(page)).toHaveCount(count);
});

test("§4.2 an unknown ?occasion= shows All designs", async ({ page }) => {
  await page.goto("/cakes?occasion=nonsense");
  await expect(pill(page, "All designs")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(cards(page)).toHaveCount(12);
});

test("White behind the cards (Bohoka 2026-12-10): phone edge to edge with only the outer corners round; tablet and desktop a soft shadow", async ({
  page,
}, testInfo) => {
  await page.goto("/cakes");
  const grid = page.locator("[role=list][aria-label=Designs]");
  const band = grid.locator("..");
  await expect(band.locator(".ombre")).toHaveCount(0);
  expect(
    await band.evaluate((el) => [
      getComputedStyle(el).backgroundImage,
      getComputedStyle(el.parentElement!).backgroundColor,
    ]),
  ).toEqual(["none", "rgb(255, 255, 255)"]);
  const corners = (i: number) =>
    cards(page)
      .nth(i)
      .evaluate((cell) => {
        const s = getComputedStyle(cell.firstElementChild!);
        return [
          s.borderTopLeftRadius,
          s.borderTopRightRadius,
          s.borderBottomRightRadius,
          s.borderBottomLeftRadius,
        ].map((r) => parseFloat(r) > 0);
      });
  const box = (i: number) => cards(page).nth(i).boundingBox();
  if (testInfo.project.name === "phone") {
    const width = page.viewportSize()!.width;
    const [a, b, c] = await Promise.all([box(0), box(1), box(2)]);
    // Two columns, edge to edge, touching.
    expect(a!.x).toBe(0);
    expect(b!.x).toBeCloseTo(a!.x + a!.width, 0);
    expect(b!.x + b!.width).toBeCloseTo(width, 0);
    expect(c!.y).toBeCloseTo(a!.y + a!.height, 0);
    expect(await corners(0)).toEqual([true, false, false, false]);
    expect(await corners(1)).toEqual([false, true, false, false]);
    expect(await corners(5)).toEqual([false, false, false, false]);
    expect(await corners(10)).toEqual([false, false, false, true]);
    expect(await corners(11)).toEqual([false, false, true, false]);
    expect(
      await cards(page)
        .nth(5)
        .evaluate(
          (cell) => getComputedStyle(cell.firstElementChild!).boxShadow,
        ),
    ).toBe("none");
    // After Show the next 2, the new last two take the bottom corners.
    await more(page).click();
    await expect(cards(page)).toHaveCount(14);
    expect(await corners(11)).toEqual([false, false, false, false]);
    expect(await corners(12)).toEqual([false, false, false, true]);
    expect(await corners(13)).toEqual([false, false, true, false]);
  } else {
    expect(await corners(5)).toEqual([true, true, true, true]);
    expect(
      await cards(page)
        .nth(5)
        .evaluate(
          (cell) => getComputedStyle(cell.firstElementChild!).boxShadow,
        ),
    ).toContain("rgba(46, 27, 69, 0.15)");
  }
});

test("phone: no View, the whole card is the link and presses like a button; a faint line between cards (Bohoka 2026-12-10)", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "the phone card");
  await page.goto("/cakes");
  const first = cards(page).first();
  await expect(first.getByRole("link", { name: /^View/ })).toBeHidden();
  // One link per card, named by the cake.
  await expect(first.getByRole("link")).toHaveCount(1);
  await expect(first.getByRole("link")).toHaveAccessibleName("The Lothian");
  // The hairline: right of the left card, under the cards of the first row.
  const line = (cell: number, part: "::after" | "::before") =>
    cards(page)
      .nth(cell)
      .evaluate((el, part) => getComputedStyle(el, part).backgroundColor, part);
  expect(await line(0, "::after")).toBe("rgba(36, 27, 51, 0.08)");
  expect(await line(1, "::before")).toBe("rgba(36, 27, 51, 0.08)");
  expect(await line(1, "::after")).toBe("rgba(0, 0, 0, 0)");
  // The last row's bottom edge has the same faint line, along its round corners (Bohoka 2026-12-10).
  const bottom = (cell: number) =>
    cards(page)
      .nth(cell)
      .evaluate((el) => getComputedStyle(el.firstElementChild!).boxShadow);
  expect(await bottom(11)).toContain("rgba(36, 27, 51, 0.08)");
  expect(await bottom(10)).toContain("rgba(36, 27, 51, 0.08)");
  expect(await bottom(9)).toBe("none");
  // Holding a finger on the description presses the whole card (ANIM-07), and lifting it opens the cake.
  const article = first.locator("[data-cake-card]");
  const p = (await first.locator("p").first().boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const touch = (
    type: "touchStart" | "touchEnd",
    points: { x: number; y: number }[],
  ) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  const at = { x: p.x + p.width / 2, y: p.y + p.height / 2 };
  await touch("touchStart", [at]);
  await expect
    .poll(() =>
      article.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a),
    )
    .toBeLessThan(1);
  await touch("touchEnd", []);
  await expect(page).toHaveURL(/\/cakes\/the-lothian$/);
});

test("tablet and desktop: no View, the card is the link with a square picture, grows 5 % under the cursor and opens the cake (Bohoka 2026-12-10)", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "phone", "wider screens");
  await page.goto("/cakes");
  const first = cards(page).first();
  await expect(first.getByRole("link", { name: /^View/ })).toBeHidden();
  await expect(first.getByRole("link")).toHaveCount(1);
  await expect(first.getByRole("link")).toHaveAccessibleName("The Lothian");
  const article = first.locator("[data-cake-card]");
  await article.evaluate((el) => el.scrollIntoView({ block: "center" }));
  // The picture is square and as wide as the card.
  const pic = (await first.locator("[data-media]").boundingBox())!;
  const card = (await article.boundingBox())!;
  expect(Math.abs(pic.width - pic.height)).toBeLessThan(1);
  expect(Math.abs(pic.width - card.width)).toBeLessThan(1);
  if (testInfo.project.name === "desktop") {
    // Three columns filling the page: 1200 of 1280 design px.
    const vw = page.viewportSize()!.width;
    const third = (await cards(page).nth(2).boundingBox())!;
    expect(third.x + third.width - card.x).toBeCloseTo((vw * 1200) / 1280, 0);
  } else {
    // Tablet: two big cards in a row across the page, 40 px from its sides; the name and price at their desktop size.
    const vw = page.viewportSize()!.width;
    const second = (await cards(page).nth(1).boundingBox())!;
    expect(second.y).toBeCloseTo(card.y, 0);
    expect(card.x).toBeCloseTo(40, 0);
    expect(second.x + second.width).toBeCloseTo(vw - 40, 0);
    expect(
      await first
        .getByRole("heading")
        .evaluate((el) => getComputedStyle(el).fontSize),
    ).toBe("27px");
  }
  // The price stands on the name's line, to its right.
  const name = (await first.getByRole("heading").boundingBox())!;
  const price = (await first.getByText(/^From £/).boundingBox())!;
  expect(price.x).toBeGreaterThan(name.x + 40);
  expect(
    Math.abs(price.y + price.height - (name.y + name.height)),
  ).toBeLessThan(8);
  // A cursor on the description grows the whole card by 5 % (ANIM-07, half a button's growth); a click opens it.
  const p = (await first.locator("p").first().boundingBox())!;
  await page.mouse.move(p.x + p.width / 2, p.y + p.height / 2);
  await expect
    .poll(() =>
      article.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a),
    )
    .toBeCloseTo(1.05, 2);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page).toHaveURL(/\/cakes\/the-lothian$/);
});

test("axe: no violations, with every card shown", async ({
  page,
}, testInfo) => {
  await page.goto("/cakes?shown=24");
  await expect(cards(page)).toHaveCount(14);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath(`${testInfo.project.name}_catalogue.png`),
    fullPage: true,
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("every design shows; no pills or paging", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "one browser is enough");
    await page.goto("/cakes");
    await expect(
      page.locator("[role=list][aria-label=Designs] > [role=listitem]"),
    ).toHaveCount(14);
    await expect(page.locator("[role=listitem]").last()).toBeVisible();
    await expect(page.getByRole("group", { name: "Occasion" })).toBeHidden();
  });
});

// Slice 3.3: the search field and the result motion (§4.2, ANIM-05, ANIM-16).
const field = (page: Page) =>
  page.getByRole("searchbox", { name: "Search the cakes" });

test("search: live from 2 characters, after 250 ms, ?q= kept, the count names the word", async ({
  page,
}) => {
  await page.goto("/cakes");
  await expect(page.getByRole("search")).toBeVisible();
  await expect(field(page)).toHaveAttribute(
    "placeholder",
    "Search by name or flavour",
  );
  await field(page).fill("r");
  await page.waitForTimeout(400);
  await expect(cards(page)).toHaveCount(12);
  await field(page).fill("rose");
  await expect(names(page)).toHaveText(["Almond & Rose"]);
  await expect(page).toHaveURL(/\/cakes\?q=rose$/);
  await expect(page.getByText("1 design for “rose”")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Or start a bespoke enquiry →" }),
  ).toBeVisible();
});

test("search: name matches first, then the rest; every word must match; accents ignored", async ({
  page,
}) => {
  await page.goto("/cakes");
  await field(page).fill("SEA salt");
  await expect(names(page)).toHaveText(["Cocoa & Sea Salt"]);
  await field(page).fill("raspberry lothian");
  await expect(names(page)).toHaveText(["The Lothian"]);
});

test("search inside the pill; changing the pill keeps the text; × clears and keeps focus", async ({
  page,
}) => {
  await page.goto("/cakes");
  await pill(page, "Corporate").click();
  await field(page).fill("ribbon");
  await expect(names(page)).toHaveText(["Tartan Ribbon"]);
  await expect(page).toHaveURL(/occasion=corporate&q=ribbon/);
  await pill(page, "Kids’ parties").click();
  await expect(field(page)).toHaveValue("ribbon");
  await expect(
    page.getByRole("heading", { name: "No designs match “ribbon”" }),
  ).toBeVisible();
  // Search all designs switches to All designs and keeps the text.
  await page.getByRole("button", { name: "Search all designs" }).click();
  await expect(pill(page, "All designs")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(names(page)).toHaveText(["Tartan Ribbon"]);
  await page.getByRole("button", { name: "Clear the search" }).click();
  await expect(field(page)).toHaveValue("");
  await expect(field(page)).toBeFocused();
  await expect(cards(page)).toHaveCount(12);
});

test("nothing found: the heading, the advice, no “Search all designs” under All designs, bespoke link; Esc clears", async ({
  page,
}) => {
  await page.goto("/cakes");
  await field(page).fill("zzz");
  await expect(
    page.getByRole("heading", { name: "No designs match “zzz”" }),
  ).toBeVisible();
  await expect(
    page.getByText("Try another word, or ask me for it as a bespoke cake."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Search all designs" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Start a bespoke enquiry" }).last(),
  ).toHaveAttribute("href", "/bespoke");
  await expect(
    page.getByRole("status").filter({ hasText: "No designs match" }),
  ).toHaveCount(1);
  await field(page).press("Escape");
  await expect(field(page)).toHaveValue("");
  await expect(field(page)).toBeFocused();
  await expect(cards(page)).toHaveCount(12);
});

test("a shared ?q= address opens with the result", async ({ page }) => {
  await page.goto("/cakes?q=peony");
  await expect(field(page)).toHaveValue("peony");
  await expect(names(page)).toHaveText(["Sugar Peony"]);
});

test("ANIM-16: leaving cards fade 0–120, staying move 80–320, new fade in 160–320", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "one browser is enough");
  await page.goto("/cakes");
  await pill(page, "Weddings").click();
  const timings = await page.evaluate(() =>
    document
      .querySelector("[role=list][aria-label=Designs]")!
      .getAnimations({ subtree: true })
      .map((a) => {
        const t = a.effect!.getComputedTiming();
        return `${t.delay}+${t.duration}`;
      }),
  );
  expect(timings).toContain("0+120"); // leaving
  expect(timings).toContain("80+240"); // staying, moved
  await pill(page, "All designs").click();
  const back = await page.evaluate(() =>
    document
      .querySelector("[role=list][aria-label=Designs]")!
      .getAnimations({ subtree: true })
      .map(
        (a) =>
          `${a.effect!.getComputedTiming().delay}+${a.effect!.getComputedTiming().duration}`,
      ),
  );
  expect(back).toContain("160+160"); // entering
});

test("ANIM-16 reduced motion: the result changes at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/cakes");
  await pill(page, "Weddings").click();
  expect(
    await page.evaluate(
      () =>
        document
          .querySelector("[role=list][aria-label=Designs]")!
          .getAnimations({ subtree: true }).length,
    ),
  ).toBe(0);
  await expect(cards(page)).toHaveCount(7);
});

test("axe: no violations while searching and when nothing is found", async ({
  page,
}, testInfo) => {
  await page.goto("/cakes");
  await field(page).fill("choc");
  await page.waitForTimeout(800);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath(`${testInfo.project.name}_search.png`),
  });
  await field(page).fill("zzz");
  await page.waitForTimeout(800);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath(`${testInfo.project.name}_none.png`),
  });
});

test("large screens: three big cards fill the row; a fourth only once each stays as big as at 1920 (Bohoka 2026-12-16)", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "sets its own viewport");
  // [window width, columns, card width]: the page less 2 × 40 sides and the 28 px gaps, shared out.
  for (const [width, columns, card] of [
    [1280, 3, 381.33],
    [1440, 3, 434.67],
    [1920, 3, 594.67],
    [2200, 3, 688],
    [2560, 4, 599],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/cakes");
    await expect(page.locator("[data-cake-card]").first()).toBeVisible();
    const row = await page.evaluate(() => {
      const cards = [...document.querySelectorAll("[data-cake-card]")].map(
        (c) => c.getBoundingClientRect(),
      );
      const first = cards.filter((c) => Math.abs(c.top - cards[0].top) < 2);
      const picture = document
        .querySelector("[data-cake-card] [data-media]")!
        .getBoundingClientRect();
      return {
        count: first.length,
        widths: first.map((c) => c.width),
        height: first[0].height,
        picture: [picture.width, picture.height],
        gaps: first.slice(1).map((c, i) => c.left - first[i].right),
        left: first[0].left,
        right: document.documentElement.clientWidth - first.at(-1)!.right,
      };
    });
    expect(row.count, `${width}px`).toBe(columns);
    for (const w of row.widths) expect(w, `${width}px`).toBeCloseTo(card, 0);
    for (const g of row.gaps) expect(g, `${width}px`).toBeCloseTo(28, 0);
    expect(row.left, `${width}px`).toBeCloseTo(40, 0);
    expect(row.right, `${width}px`).toBeCloseTo(40, 0);
    // The picture stays square and fills the card's width.
    expect(row.picture[0], `${width}px`).toBeCloseTo(card, 0);
    expect(row.picture[1], `${width}px`).toBeCloseTo(row.picture[0], 0);
  }
});
