import { expect, test, type Page } from "@playwright/test";

// Bohoka's video 2026-12-16 („Néha még előfordulnak ilyenek, hogy nincs oldalváltás animáció, csak hirtelen váltás”):
// a page left open while a new version of the site went live loads the whole next page (Next.js never mixes an old
// page with a new version's parts). The new page opens as it would inside the site, on the browser's pictures of the
// old page (a cross-document view transition: src/motion/page-reveal.ts, page-reveal.css).

type Reveal = {
  /** The page that loaded whole (its document's path). */
  load: string;
  vt: boolean;
  kind: string | null;
  done: boolean;
  after?: string | null;
  names?: number;
};

/** Every content answer says it comes from a newer version of the site (as after a deployment). */
async function newerVersion(page: Page) {
  await page.route("**/*", async (route) => {
    if (route.request().headers()["rsc"] !== "1") return route.continue();
    try {
      const res = await route.fetch();
      await route.fulfill({
        response: res,
        headers: {
          ...res.headers(),
          "x-nextjs-deployment-id": "a-newer-version",
        },
      });
    } catch {
      // The page was left meanwhile (its loads cut off): nothing to answer.
    }
  });
}

/** Notes how each page was revealed: with a view transition or not, its kind, and what is left once it ends. */
async function watchReveal(page: Page) {
  await page.addInitScript(() => {
    addEventListener("pagereveal", (e) => {
      const w = window as unknown as { __reveal: Reveal };
      const vt = (e as PageRevealEvent).viewTransition;
      const html = document.documentElement;
      const nav = performance.getEntriesByType("navigation")[0];
      const r: Reveal = {
        load: new URL(nav.name).pathname,
        vt: !!vt,
        kind: null,
        done: !vt,
      };
      w.__reveal = r;
      // The site's own pagereveal listener (layout.tsx PAGE_REVEAL) runs after this one.
      setTimeout(() => {
        r.kind = html.dataset.pageReveal ?? null;
      }, 0);
      // What is left once it ended (after the site's own listener tidied up).
      vt?.finished.finally(() =>
        setTimeout(() => {
          r.done = true;
          r.after = html.dataset.pageReveal ?? null;
          r.names = [...document.querySelectorAll<HTMLElement>("*")].filter(
            (el) => el.style?.viewTransitionName,
          ).length;
        }, 0),
      );
    });
  });
}

const reveal = (page: Page) =>
  page
    .evaluate(
      () => (window as unknown as { __reveal?: Reveal }).__reveal ?? null,
    )
    .catch(() => null);

test.describe("a page left open over a new version: the next page loads whole", () => {
  test.beforeEach(async ({ page }) => {
    await watchReveal(page);
    await newerVersion(page);
  });

  test("a link: the new page rises in over the old one, as inside the site", async ({
    page,
  }) => {
    await page.goto("/gallery");
    await page.locator('main a[href="/bespoke"]').first().click();
    await expect
      .poll(() => reveal(page), { timeout: 15_000 })
      .toMatchObject({
        load: "/bespoke",
        vt: true,
        kind: "rise",
        done: true,
        after: null,
        names: 0,
      });
  });

  test("with reduced motion: the new page simply shows", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/gallery");
    await page.locator('main a[href="/bespoke"]').first().click();
    await expect
      .poll(() => reveal(page), { timeout: 15_000 })
      .toMatchObject({ load: "/bespoke", vt: false, kind: null });
  });

  test("from the menu: its circles close over the new page (ANIM-03)", async ({
    page,
  }, info) => {
    test.skip(
      info.project.name === "desktop",
      "the desktop header has no menu",
    );
    await page.goto("/gallery");
    await page.locator("[data-menu-button]").click();
    await page
      .locator("[data-menu-overlay] a", { hasText: "Bespoke" })
      .first()
      .click();
    await expect
      .poll(() => reveal(page), { timeout: 15_000 })
      .toMatchObject({
        load: "/bespoke",
        vt: true,
        kind: "menu",
        done: true,
        after: null,
        names: 0,
      });
  });

  test("a cake card: its picture goes on to the cake page's picture", async ({
    page,
  }) => {
    await page.goto("/cakes");
    const card = page.locator("[data-cake-card]").first();
    const href = await card.locator("a").first().getAttribute("href");
    await card.locator("a").first().click();
    await expect
      .poll(() => reveal(page), { timeout: 15_000 })
      .toMatchObject({
        load: href,
        vt: true,
        kind: "card",
        done: true,
        after: null,
        names: 0,
      });
  });

  test("Back: no transition (as inside the site)", async ({ page }) => {
    await page.goto("/gallery");
    await page.locator('main a[href="/bespoke"]').first().click();
    await expect
      .poll(() => reveal(page), { timeout: 15_000 })
      .toMatchObject({ load: "/bespoke", done: true });
    await page.goBack();
    await expect(page).toHaveURL(/\/gallery$/);
    await expect
      .poll(() => reveal(page), { timeout: 15_000 })
      .toMatchObject({ load: "/gallery", vt: false, kind: null });
  });
});

test("the developer switch (/dev/motion): every page change in the tab loads the whole page", async ({
  page,
}) => {
  await watchReveal(page);
  await page.goto("/dev/motion");
  const toggle = page.getByTestId("new-version");
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Go to Home" }).click();
  await expect
    .poll(() => reveal(page), { timeout: 15_000 })
    .toMatchObject({ load: "/", vt: true, kind: "rise", done: true });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("every page change loads the whole page and simply shows it (no browser cross-fade: a tap in it was lost)", async ({
    page,
    context,
  }) => {
    const cdp = await context.newCDPSession(page);
    const inTransition = async () =>
      (
        await cdp.send("Runtime.evaluate", {
          expression:
            "!!document.activeViewTransition || document.getAnimations().some((a) => String(a.effect && a.effect.pseudoElement).startsWith('::view-transition'))",
          returnByValue: true,
        })
      ).result.value as boolean;
    await page.goto("/gallery");
    await page.locator('main a[href="/bespoke"]').first().click();
    await page.waitForURL("**/bespoke", { waitUntil: "commit" });
    const seen: boolean[] = [];
    for (let i = 0; i < 30; i++) {
      seen.push(await inTransition().catch(() => false));
      await page.waitForTimeout(20);
    }
    expect(seen).not.toContain(true);
  });
});
