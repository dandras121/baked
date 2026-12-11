import { expect, test } from "@playwright/test";
import { signIn } from "./admin-helpers";

// Slice 11.1: the staging site — a build like the live one (VERCEL_ENV=production) with BBL_STAGING=1.
// Runs only against such a build: STAGING_E2E=1 (README “Staging”); the normal test server skips it.
test.skip(process.env.STAGING_E2E !== "1", "needs a staging build");

test("staging is never indexed: robots.txt closes everything, every page says noindex", async ({
  request,
}) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toMatch(/Disallow: \/\s*$/m);
  expect(robots).not.toMatch(/Sitemap:/);
  for (const path of ["/", "/cakes", "/about"]) {
    const r = await request.get(path);
    expect(r.headers()["x-robots-tag"]).toContain("noindex");
  }
});

test("the developer pages: 404 signed out, open for a signed-in admin", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "one width is enough");
  const out = await page.goto("/dev/mail");
  expect(out?.status()).toBe(404);
  await signIn(page, "Stagingtester");
  const inside = await page.goto("/dev/mail");
  expect(inside?.status()).toBe(200);
});

test("the hero is the live one: one slide, no dashes", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("hero")).toHaveCount(1);
  await expect(page.locator("[data-hero-slider]")).toHaveCount(0);
});
