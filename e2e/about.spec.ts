import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { INITIAL_SETTINGS as S } from "../src/lib/settings";

// Slice 2.4: About Linda (§4.3).
test("About Linda: heading, sections, description from the first sentence", async ({
  page,
}) => {
  await page.goto("/about");
  await expect(
    page.getByRole("heading", { level: 1, name: "Hello, I am Linda" }),
  ).toBeAttached();
  await expect(
    page.getByRole("heading", { name: "What do we offer?" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Part of the\s*local community/ }),
  ).toBeVisible();
  await expect(page).toHaveTitle("About Linda — Baked by Linda");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    `The baker and owner of ${S.tradingName}.`,
  );
  await expect(
    page.getByText(`The baker and owner of ${S.tradingName}.`, {
      exact: false,
    }),
  ).toBeVisible();
});

test("“What do we offer?”: phone swipe row with the indicator and centre on click; wider: side by side, not pressable", async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/about");
  const cards = page.getByRole("list", { name: "What we offer" }).locator("li");
  await expect(cards).toHaveCount(3);
  if (info.project.name !== "phone") {
    await expect(
      page.getByRole("button", { name: /^Card \d of 3$/ }),
    ).toHaveCount(0);
    await expect(cards.first()).not.toHaveAttribute("data-pressable", "");
    const [a, b] = await Promise.all([
      cards.nth(0).boundingBox(),
      cards.nth(1).boundingBox(),
    ]);
    expect(Math.abs(a!.y - b!.y)).toBeLessThan(2); // side by side
    return;
  }
  await expect(
    page.getByRole("button", { name: "Card 1 of 3" }),
  ).toHaveAttribute("aria-current", "true");
  await cards.nth(1).click();
  await expect(
    page.getByRole("button", { name: "Card 2 of 3" }),
  ).toHaveAttribute("aria-current", "true");
  const [card, viewport] = [
    await cards.nth(1).boundingBox(),
    page.viewportSize()!,
  ];
  expect(Math.abs(card!.x + card!.width / 2 - viewport.width / 2)).toBeLessThan(
    3,
  );
  await page.getByRole("button", { name: "Card 3 of 3" }).click();
  await expect(
    page.getByRole("button", { name: "Card 3 of 3" }),
  ).toHaveAttribute("aria-current", "true");
});

test("About Linda: no horizontal scroll, no axe violations", async ({
  page,
}) => {
  await page.goto("/about");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
});

test("the three sections sit as far apart as each other, from the last line (or the dashes) to the next title's letters (Bohoka 2026-12-16)", async ({
  page,
}, info) => {
  const widths =
    info.project.name === "desktop"
      ? [1280, 1440, 1920]
      : info.project.name === "tablet"
        ? [1024, 768]
        : [402];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/about");
    await page.evaluate(() => document.fonts.ready);
    if (width < 768)
      await expect(
        page.getByRole("button", { name: "Card 1 of 3" }),
      ).toBeVisible();
    const { gap1, gap2 } = await page.evaluate(() => {
      const ctx = document.createElement("canvas").getContext("2d")!;
      const metrics = (el: Element) => {
        const cs = getComputedStyle(el);
        ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        return ctx.measureText(el.textContent ?? "");
      };
      const rects = (el: Element) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return [...range.getClientRects()].filter((r) => r.height > 0);
      };
      // Where the letters start and end, not the line boxes (the titles are larger type).
      const inkTop = (el: Element) => {
        const m = metrics(el);
        return (
          Math.min(...rects(el).map((r) => r.top)) +
          m.fontBoundingBoxAscent -
          m.actualBoundingBoxAscent
        );
      };
      const inkBottom = (el: Element) => {
        const m = metrics(el);
        return (
          Math.max(...rects(el).map((r) => r.bottom)) -
          (m.fontBoundingBoxDescent - m.actualBoundingBoxDescent)
        );
      };
      const q = (s: string) => document.querySelector(s)!;
      const dashes = document.querySelector(
        "section[aria-labelledby=what-we-offer] [class*=indicator]",
      );
      const dashBox = dashes?.getBoundingClientRect();
      const offerBottom =
        dashBox && dashBox.height > 0
          ? dashBox.bottom
          : Math.max(
              ...[
                ...document.querySelectorAll(
                  "section[aria-labelledby=what-we-offer] [class*=cardText]",
                ),
              ].map(inkBottom),
            );
      const introBottom = Math.max(
        inkBottom(q("[class*=introText]")),
        q("[class*=portrait]").getBoundingClientRect().bottom,
      );
      return {
        gap1: inkTop(q("#what-we-offer")) - introBottom,
        gap2: inkTop(q("#local-community")) - offerBottom,
      };
    });
    expect(Math.abs(gap1 - gap2), `${width}px: ${gap1} / ${gap2}`).toBeLessThan(
      5,
    );
    // Desktop: 10% closer than the first 90 px (Bohoka 2026-12-16).
    if (width === 1280) expect(gap1).toBeCloseTo(81, -1);
  }
});

test("every section in the same centred column: 53 design px from both sides (Bohoka 2026-12-16)", async ({
  page,
}, info) => {
  test.skip(info.project.name === "phone", "the side-by-side layout");
  for (const width of info.project.name === "desktop" ? [1280, 1920] : [1024]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/about");
    await page.evaluate(() => document.fonts.ready);
    const e = await page.evaluate(() => {
      const box = (s: string) =>
        document.querySelector(s)!.getBoundingClientRect();
      const lines = (el: Element) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return [...range.getClientRects()].filter((r) => r.width > 0);
      };
      const titles = [
        ...document.querySelectorAll(
          "section[aria-labelledby=what-we-offer] [class*=cardTitle]",
        ),
      ].map((t) => lines(t)[0]);
      const u =
        innerWidth >= 1281
          ? Math.min(innerWidth, 2560) / 1280
          : innerWidth / 1280;
      return {
        u,
        width: innerWidth,
        introLeft: lines(document.querySelector("[class*=introText]")!)[0].left,
        portraitRight: box("[class*=portrait]").right,
        firstCard: titles[0].left,
        // The last card ends where its title or its text does, whichever is wider.
        lastCard: [
          ...document.querySelectorAll(
            "section[aria-labelledby=what-we-offer] [class*=card]:not([class*=cardT]):not([class*=cards])",
          ),
        ]
          .at(-1)!
          .getBoundingClientRect().right,
        lefts: titles.map((t) => t.left),
        rights: titles.map((t) => t.right),
        localLeft: lines(document.querySelector("#local-community")!)[0].left,
        photoRight: box("[class*=community]").right,
      };
    });
    const side = 53 * e.u;
    expect(e.introLeft, `${width}`).toBeCloseTo(side, 0);
    expect(e.localLeft, `${width}`).toBeCloseTo(side, 0);
    expect(e.firstCard, `${width}`).toBeCloseTo(side, 0);
    expect(e.width - e.portraitRight, `${width}`).toBeCloseTo(side, 0);
    expect(e.width - e.photoRight, `${width}`).toBeCloseTo(side, 0);
    expect(e.width - e.lastCard, `${width}`).toBeCloseTo(side, 0);
  }
});
