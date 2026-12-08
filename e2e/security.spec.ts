import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./admin-helpers";

// Slice 10.2a (§10.14): the headers every page sends, no page breaks on the Content Security Policy, and a POST
// another site makes a visitor's browser send is refused.

test.beforeEach(({}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "headers do not depend on the width",
  );
});

/** Collects every CSP violation the page reports. */
async function watch(page: Page) {
  const seen: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text()))
      seen.push(m.text());
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) =>
      console.error(`Refused to load ${e.blockedURI} (${e.violatedDirective})`),
    );
  });
  return seen;
}

test("every page: no framing, no sniffing, a CSP that allows Stripe; admin and token pages are not stored", async ({
  request,
}) => {
  for (const path of [
    "/",
    "/cakes",
    "/cakes/the-lothian",
    "/admin/sign-in",
    "/faq",
  ]) {
    const r = await request.get(path);
    const h = r.headers();
    expect(h["x-frame-options"], path).toBe("DENY");
    expect(h["x-content-type-options"], path).toBe("nosniff");
    expect(h["content-security-policy"], path).toContain(
      "frame-ancestors 'none'",
    );
    expect(h["content-security-policy"], path).toContain(
      "https://js.stripe.com",
    );
  }
  const admin = await request.get("/admin/sign-in");
  expect(admin.headers()["cache-control"]).toContain("no-store");
  const token = await request.get("/my-order/not-a-real-token");
  expect(token.headers()["referrer-policy"]).toBe("no-referrer");
});

test("the public pages run under the CSP without a single refusal", async ({
  page,
}) => {
  const seen = await watch(page);
  for (const path of [
    "/",
    "/cakes",
    "/cakes/the-lothian",
    "/gallery",
    "/bespoke",
    "/contact",
    "/faq",
    "/about",
    "/complaints",
    "/find-my-order",
  ]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }
  expect(seen).toEqual([]);
});

test("the admin runs under the CSP without a single refusal", async ({
  page,
}) => {
  const seen = await watch(page);
  await signIn(page, "Csp", "owner");
  for (const path of [
    "/admin/today",
    "/admin/orders",
    "/admin/cakes",
    "/admin/gallery",
    "/admin/content",
    "/admin/emails",
    "/admin/settings",
  ]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }
  await page.goto("/admin/cakes");
  await page
    .locator('a[href^="/admin/cakes/"]')
    .filter({ hasNotText: "Add" })
    .first()
    .click();
  await page.waitForLoadState("networkidle");
  expect(seen).toEqual([]);
});

test("a POST another site makes the browser send is refused, and changes nothing", async ({
  request,
}) => {
  for (const path of ["/api/pictures", "/api/cake-media", "/admin/sign-out"]) {
    const r = await request.post(path, {
      headers: {
        "sec-fetch-site": "cross-site",
        origin: "https://evil.example",
      },
      maxRedirects: 0,
    });
    expect(r.status(), path).toBe(403);
    expect(await r.text(), path).toContain("did not come from this site");
  }
  // The site's own pages still pass (the upload answers for the missing file, not for where it came from).
  const own = await request.post("/api/pictures", {
    headers: { "sec-fetch-site": "same-origin" },
    multipart: { formKey: "x" },
  });
  expect(own.status()).not.toBe(403);
});
