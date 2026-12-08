import { expect, test, type Page } from "@playwright/test";
import { sql } from "drizzle-orm";
import { connect } from "../src/db/client";
import { cakes } from "../src/db/schema";
import { INITIAL_SETTINGS as S } from "../src/lib/settings";

// Slice 10.3: canonical addresses, link previews, structured data and the cakes in the sitemap (§10.12).
// Read-only: one viewport is enough.
test.beforeEach(({}, info) =>
  test.skip(info.project.name !== "desktop", "Page metadata: one viewport"),
);

const PAGES: [path: string, title: string][] = [
  ["/", "Baked by Linda — Celebration cakes in West Lothian"],
  ["/cakes", "The full range — Baked by Linda"],
  ["/cakes/the-lothian", "The Lothian — Baked by Linda"],
  ["/bespoke", "Bespoke enquiry — Baked by Linda"],
  ["/gallery", "Gallery — Baked by Linda"],
  ["/about", "About Linda — Baked by Linda"],
  ["/faq", "FAQ — Baked by Linda"],
  ["/contact", "Contact — Baked by Linda"],
  ["/find-my-order", "Find my order — Baked by Linda"],
  ["/complaints", "Complaints procedure — Baked by Linda"],
  ["/terms", "Terms and conditions — Baked by Linda"],
  ["/privacy", "Privacy policy — Baked by Linda"],
  ["/cookies", "Cookie policy — Baked by Linda"],
  ["/delivery-and-collection", "Delivery & collection — Baked by Linda"],
  ["/cancellations", "Cancellations & refunds — Baked by Linda"],
  ["/accessibility", "Accessibility statement — Baked by Linda"],
  ["/allergens", "Allergen information — Baked by Linda"],
];

const meta = (page: Page, attr: "name" | "property", key: string) =>
  page.locator(`meta[${attr}="${key}"]`).first().getAttribute("content");

/** The JSON-LD blocks of the page. */
const ld = async (page: Page) =>
  (
    await page.locator('script[type="application/ld+json"]').allTextContents()
  ).map((t) => JSON.parse(t) as Record<string, unknown>);

test("every public page: its own title and description, a canonical address and a link preview with a picture", async ({
  page,
}) => {
  const descriptions = new Set<string>();
  for (const [path, title] of PAGES) {
    // A query string never makes another page: the canonical address is the page's own.
    await page.goto(`${path}?utm_source=test`);
    await expect(page, path).toHaveTitle(title);
    const description = await meta(page, "name", "description");
    expect(description, path).toBeTruthy();
    descriptions.add(description!);
    const canonical = await page
      .locator('link[rel="canonical"]')
      .getAttribute("href");
    expect(new URL(canonical!).pathname, path).toBe(path);
    expect(canonical, path).not.toContain("utm_source");
    expect(await meta(page, "property", "og:title"), path).toBe(title);
    expect(await meta(page, "property", "og:description"), path).toBe(
      description,
    );
    expect(await meta(page, "property", "og:site_name"), path).toBe(
      "Baked by Linda",
    );
    expect(await meta(page, "property", "og:image"), path).toMatch(
      /^https?:\/\/.+\.(jpg|jpeg|png|webp)/,
    );
    expect(await meta(page, "name", "twitter:card"), path).toBe(
      "summary_large_image",
    );
  }
  // One description per page (§10.12).
  expect(descriptions.size).toBe(PAGES.length);
});

test("the default preview picture is the hero photo, 1200 × 630", async ({
  page,
  request,
}) => {
  await page.goto("/gallery");
  const image = (await meta(page, "property", "og:image"))!;
  expect(image).toMatch(/\/og\/default\.jpg$/);
  expect(await meta(page, "property", "og:image:width")).toBe("1200");
  expect(await meta(page, "property", "og:image:height")).toBe("630");
  const r = await request.get(new URL(image).pathname);
  expect(r.status()).toBe(200);
  expect(r.headers()["content-type"]).toBe("image/jpeg");
});

test("Home: a Bakery with the business facts from Settings; a cake page: a Product with its price range", async ({
  page,
}) => {
  await page.goto("/");
  const [bakery] = await ld(page);
  expect(bakery).toMatchObject({
    "@type": "Bakery",
    name: S.tradingName,
    telephone: S.phone,
    email: S.email,
    address: {
      streetAddress: S.addressLine,
      addressLocality: S.town,
      postalCode: S.postcode,
      addressCountry: "GB",
    },
  });
  await page.goto("/cakes/the-lothian");
  const [product] = await ld(page);
  expect(product).toMatchObject({
    "@type": "Product",
    name: "The Lothian",
    offers: { "@type": "AggregateOffer", priceCurrency: "GBP" },
  });
  const offers = product.offers as { lowPrice: string; highPrice: string };
  expect(offers.lowPrice).toMatch(/^\d+\.\d\d$/);
  expect(Number(offers.highPrice)).toBeGreaterThanOrEqual(
    Number(offers.lowPrice),
  );
  // The price the page shows as “From £…” is the low price.
  await expect(page.locator("main")).toContainText(
    `From £${Number(offers.lowPrice).toFixed(0)}`,
  );
});

test("the sitemap lists every visible cake and no hidden one", async ({
  request,
}) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const { db, close } = connect();
  try {
    const rows = await db
      .select({
        slug: cakes.slug,
        visible: sql<boolean>`${cakes.visible} and ${cakes.deletedAt} is null`,
      })
      .from(cakes);
    expect(rows.some((c) => c.visible)).toBe(true);
    for (const c of rows)
      if (c.visible) expect(sitemap).toContain(`/cakes/${c.slug}</loc>`);
      else expect(sitemap).not.toContain(`/cakes/${c.slug}</loc>`);
  } finally {
    await close();
  }
});
