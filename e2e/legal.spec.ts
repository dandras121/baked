import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { LEGAL_SEED } from "../src/lib/legal-seed";
import { INITIAL_SETTINGS as S } from "../src/lib/settings";

// Slice 2.6: the legal pages (§4.5); the Complaints procedure since 7.3.
const route = (slug: string) => `/${slug}`;

for (const page of LEGAL_SEED) {
  test(`${route(page.slug)}: title, last updated, numbered sections, Settings values, contact line`, async ({
    page: p,
  }) => {
    await p.goto(route(page.slug));
    await expect(p.getByRole("heading", { level: 1 })).toHaveText(page.title);
    await expect(p).toHaveTitle(`${page.title} — Baked by Linda`);
    await expect(
      p.getByText(/^Last updated \d{1,2} [A-Z][a-z]+ \d{4}$/),
    ).toBeVisible();
    const sections = p.locator("article section h2");
    // The Complaints procedure adds its form as the last section, “Send it here” (§7.5).
    const n =
      (page.body.match(/^## /gm) ?? []).length +
      (page.slug === "complaints" ? 1 : 0);
    await expect(sections).toHaveCount(n);
    await expect(sections.first()).toHaveText(/^1 · /);
    await expect(
      p.getByRole("navigation", { name: "On this page" }).getByRole("link"),
    ).toHaveCount(n);
    expect(await p.locator("article").innerText()).not.toMatch(/\{[a-z_]+\}/);
    await expect(
      p.locator("article").getByRole("link", { name: S.email }).last(),
    ).toHaveAttribute("href", `mailto:${S.email}`);
    await expect(
      p.locator("article").getByRole("link", { name: S.phone }).last(),
    ).toHaveAttribute("href", `tel:${S.phone.replace(/\s/g, "")}`);
  });
}

test("“On this page”: a jump scrolls to the section, updates the address and moves the focus", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/terms");
  await page
    .getByRole("link", { name: "10 · If something goes wrong" })
    .click();
  await expect(page).toHaveURL(/#if-something-goes-wrong$/);
  const heading = page.getByRole("heading", {
    name: "10 · If something goes wrong",
  });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
});

test("Cookie policy: the fixed #changing-your-mind and the preferences link opens the cookie panel", async ({
  page,
}) => {
  await page.goto("/cookies#changing-your-mind");
  await expect(page.locator("#changing-your-mind")).toHaveText(
    "5 · Changing your mind",
  );
  await page
    .locator("article")
    .getByRole("button", { name: "cookie preferences" })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Cookie settings" }),
  ).toBeVisible();
});

test("Privacy: ico.org.uk opens in a new tab, its number is a phone link", async ({
  page,
}) => {
  await page.goto("/privacy");
  await expect(
    page.getByRole("link", { name: /ico\.org\.uk/ }),
  ).toHaveAttribute("target", "_blank");
  await expect(
    page.getByRole("link", { name: "0303 123 1113" }),
  ).toHaveAttribute("href", "tel:+443031231113");
});

test("the newer look (Bohoka 2026-12-15): the big title on the left as on Contact, “On this page” a soft white panel (no grey box), each section a row — its title beside its text from the tablet up, above it on the phone", async ({
  page,
}, testInfo) => {
  const phone = testInfo.project.name === "phone";
  await page.goto("/privacy");
  // The title at the page-title size the site's other pages use, starting at the left (not centred).
  const h1 = page.getByRole("heading", { level: 1 });
  const size = await h1.evaluate((el) =>
    parseFloat(getComputedStyle(el).fontSize),
  );
  const vw = page.viewportSize()!.width;
  expect(size).toBeGreaterThan(phone ? 50 : 100);
  expect((await h1.boundingBox())!.x).toBeLessThan(vw * 0.1);
  // “Last updated” under the intro, not above the title.
  const updated = (await page.getByText(/^Last updated /).boundingBox())!;
  expect(updated.y).toBeGreaterThan((await h1.boundingBox())!.y);
  // “On this page”: white, no edge, the soft shadow, the floating corners.
  const toc = page.getByRole("navigation", { name: "On this page" });
  const look = await toc.evaluate((el) => {
    const s = getComputedStyle(el);
    return {
      background: s.backgroundColor,
      border: s.borderTopWidth,
      shadow: s.boxShadow,
      radius: s.borderTopLeftRadius,
    };
  });
  expect(look.background).toBe("rgb(255, 255, 255)");
  expect(look.border).toBe("0px");
  expect(look.shadow).not.toBe("none");
  expect(look.radius).toBe("24px");
  // A section row: from the tablet up the title on the left and the text beside it; on the phone the text below.
  const row = page.locator("article section").nth(1);
  const heading = (await row.getByRole("heading").boundingBox())!;
  const text = (await row.locator("p").first().boundingBox())!;
  if (phone) expect(text.y).toBeGreaterThan(heading.y + heading.height - 1);
  else {
    expect(text.x).toBeGreaterThan(heading.x + heading.width);
    expect(Math.abs(text.y - heading.y)).toBeLessThan(16);
  }
  // A hairline between the rows, no card around them.
  const edge = await row.evaluate((el) => {
    const s = getComputedStyle(el);
    return {
      top: s.borderTopWidth,
      fill: s.backgroundColor,
      shadow: s.boxShadow,
    };
  });
  expect(edge).toEqual({
    top: "1px",
    fill: "rgba(0, 0, 0, 0)",
    shadow: "none",
  });
});

test("no legal title, panel or row runs off the page at any width in between", async ({
  page,
}, testInfo) => {
  const widths =
    testInfo.project.name === "desktop"
      ? [768, 900, 1024, 1120, 1280, 1440]
      : testInfo.project.name === "phone"
        ? [320, 360, 375, 402, 430]
        : [1024];
  for (const slug of ["cancellations", "accessibility", "terms", "complaints"])
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(route(slug));
      const off = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const out: string[] = [];
        if (document.documentElement.scrollWidth > vw) out.push("page");
        for (const el of document.querySelectorAll(
          "article h1, article nav, article section",
        )) {
          const r = el.getBoundingClientRect();
          if (r.right > vw + 0.5 || el.scrollWidth > el.clientWidth + 1)
            out.push(el.tagName + " " + (el.textContent ?? "").slice(0, 30));
        }
        return out;
      });
      expect(off, `${slug} at ${width}`).toEqual([]);
    }
});

test("legal pages: axe, no horizontal scroll", async ({ page }) => {
  for (const slug of ["terms", "cookies"]) {
    await page.goto(route(slug));
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations, slug).toEqual([]);
  }
});
