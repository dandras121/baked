import { expect, test, type Page } from "@playwright/test";

/** How the page now on screen was loaded (null while it is being replaced: asked again). */
const loadType = (page: Page) =>
  page
    .evaluate(
      () =>
        (
          performance.getEntriesByType(
            "navigation",
          )[0] as PerformanceNavigationTiming
        ).type,
    )
    .catch(() => null);

// Bohoka 2026-11-04: “sometimes the search does not show on /cakes and the menu does not open”. A page left open
// while a new version went live asks for script parts that are gone, and nothing on it reacts. When a script part
// fails to load and is gone, the page reloads once and works.
test("a script part that is gone: the page reloads once and works", async ({
  page,
}) => {
  // The first part asked for is gone (also when the page asks again whether it is there) till the page reloads.
  let gone: string | null = null;
  let checked = false;
  await page.route("**/_next/static/chunks/*.js", (route) => {
    const request = route.request();
    gone ??= request.url();
    if (request.url() !== gone || checked) return route.continue();
    if (request.method() === "HEAD") checked = true;
    return route.fulfill({
      status: 404,
      contentType: "text/html",
      body: "<html>gone</html>",
    });
  });
  await page.goto("/cakes");
  await expect.poll(() => loadType(page)).toBe("reload");
  await expect(page.getByRole("searchbox").first()).toBeVisible();
});

// Bohoka's video 2026-12-16: a load cut off (as leaving a page cuts off its loads in Safari) is no sign of a new
// version — the part is still there, so the page is not reloaded.
test("a script part whose load was cut off but that is still there: no reload", async ({
  page,
}) => {
  let cut: string | null = null;
  await page.route("**/_next/static/chunks/*.js", (route) => {
    const request = route.request();
    if (cut === null && request.method() === "GET") {
      cut = request.url();
      return route.abort();
    }
    return route.continue();
  });
  const asked = page.waitForRequest(
    (r) => r.url() === cut && r.method() === "HEAD",
  );
  await page.goto("/cakes");
  await asked;
  await page.waitForTimeout(1000);
  expect(await loadType(page)).toBe("navigate");
});

test("touch screens: no ‹ › arrows under the Home sliders, the dashes stay", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    viewport: { width: 1366, height: 1024 },
    hasTouch: true,
  });
  const page = await ctx.newPage();
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: /^Review 1 of/ }).first(),
  ).toBeVisible();
  for (const name of [
    "Previous review",
    "Next review",
    "Previous cakes",
    "Next cakes",
  ])
    await expect(page.getByRole("button", { name })).toBeHidden();
  await ctx.close();
});
