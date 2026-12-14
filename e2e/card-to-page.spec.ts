import { expect, test, type Page } from "@playwright/test";

// The cake page opens out of the cake card (Bohoka 2026-12-11 / 12-14; src/motion/card-to-page.ts): the card's
// picture leaves the card the moment it is tapped and grows into the cake page's main picture, fluidly (no break in
// its speed, no jump), while the old page fades to white and the cake page comes up around it; the real picture
// takes over where it lands. Under 1 s; reduced motion: none.

type Frame = {
  t: number;
  path: string;
  y: number;
  /** The header's own position style (set in the page for the jump to the top: relative). */
  header: string;
  box: number[] | null;
  white: number | null;
  veil: number | null;
};
type W = { frames: Frame[]; layers: number; clickAt: number };

/** Samples, every frame from the tap, the flying picture's box and the white over the old page. */
async function watchFlight(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as W;
    w.frames = [];
    w.layers = 0;
    document.addEventListener(
      "click",
      () => {
        w.clickAt = performance.now();
        const look = (now: number) => {
          const layer = document.querySelector("[data-card-open]");
          w.layers = Math.max(
            w.layers,
            document.querySelectorAll("[data-card-open]").length,
          );
          const fly = layer?.children[1];
          const r = fly?.getBoundingClientRect();
          const veil = layer?.children[0] as HTMLElement | undefined;
          w.frames.push({
            t: now - w.clickAt,
            path: location.pathname,
            y: scrollY,
            header: (
              document.querySelector("[data-site-header]") as HTMLElement
            ).style.position,
            box: r ? [r.left, r.top, r.width, r.height] : null,
            white: veil
              ? Number(getComputedStyle(veil.lastElementChild!).opacity)
              : null,
            veil: veil ? Number(getComputedStyle(veil).opacity) : null,
          });
          if (now - w.clickAt < 2000) requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      },
      true,
    );
  });
}
const flight = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as W;
    return { frames: w.frames, layers: w.layers };
  });

async function openFromCard(page: Page) {
  await page.goto("/cakes");
  const card = page.locator("[data-cake-card]").first();
  await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(300);
  const picture = (await card.locator("[data-media]").boundingBox())!;
  await card.getByRole("link").click();
  await expect(page).toHaveURL(/\/cakes\/the-lothian$/);
  return [picture.x, picture.y, picture.width, picture.height];
}

const mainPicture = (page: Page) =>
  page.getByRole("region", { name: /Photos and videos of/ }).evaluate((el) => {
    const stage = el.querySelector<HTMLElement>("[data-item='0']");
    const shown =
      stage && getComputedStyle(stage.parentElement!).display !== "none"
        ? stage
        : el.querySelector<HTMLElement>("[data-slide]")!;
    const r = shown.getBoundingClientRect();
    return {
      box: [r.left, r.top, r.width, r.height],
      opacity: getComputedStyle(shown).opacity,
    };
  });

test("the card's picture leaves the card at once and lands exactly on the cake page's picture, fluidly, under 1 s", async ({
  page,
}) => {
  await watchFlight(page);
  const card = await openFromCard(page);
  // The motion is under 1 s (ANIMATIONS §1.1). It sets off on the second or third frame after the tap.
  let duration = 0;
  await expect
    .poll(
      async () =>
        (duration = await page
          .locator("[data-card-open] > :nth-child(2)")
          .evaluate(
            (el) =>
              Number(
                el.getAnimations()[0]?.effect?.getComputedTiming().endTime,
              ) || 0,
            undefined,
            { timeout: 500 },
          )
          .catch(() => 0)),
      { timeout: 2000, intervals: [16] },
    )
    .toBeGreaterThan(0);
  expect(duration).toBeLessThan(1000);
  await expect(page.locator("[data-card-open]")).toHaveCount(0, {
    timeout: 3000,
  });
  const { frames, layers } = await flight(page);
  // One sample per frame (two in the same frame would read as an endless speed).
  const moving = frames.filter(
    (f, i) => f.box && (i === 0 || f.t - frames[i - 1].t > 1),
  );
  // First drawn exactly over the card's picture…
  moving[0].box!.forEach((v, i) =>
    expect(Math.abs(v - card[i])).toBeLessThan(2),
  );
  // …and last exactly on the page's picture, which is then the real one, fully shown.
  const target = await mainPicture(page);
  moving
    .at(-1)!
    .box!.forEach((v, i) =>
      expect(Math.abs(v - target.box[i])).toBeLessThan(1),
    );
  expect(target.opacity).toBe("1");
  expect(layers).toBe(1);
  // Under way within a few frames of the tap.
  const off = moving.find((f) =>
    f.box!.some((v, i) => Math.abs(v - card[i]) > 0.5),
  )!;
  expect(off.t).toBeLessThan(250);
  // Fluid: frame to frame, the speed never changes all at once (a jump or a stop would).
  for (let i = 2; i < moving.length; i++) {
    const [a, b, c] = [moving[i - 2], moving[i - 1], moving[i]];
    for (let k = 0; k < 4; k++) {
      const v0 = (b.box![k] - a.box![k]) / (b.t - a.t);
      const v1 = (c.box![k] - b.box![k]) / (c.t - b.t);
      expect(
        Math.abs(v1 - v0),
        `frame ${i}, ${Math.round(c.t)} ms`,
      ).toBeLessThan(0.6);
    }
  }
  // The old page fades to white before the cake page comes up: never the two at once.
  for (const f of frames)
    if (f.veil !== null && f.veil < 0.98)
      expect(f.white!, `${Math.round(f.t)} ms`).toBeGreaterThan(0.9);
  expect(
    await page.locator("main").evaluate((el) => getComputedStyle(el).opacity),
  ).toBe("1");
});

test("no waiting: the cake page is loaded while the card is in view, so the tap fetches nothing", async ({
  page,
}) => {
  // Every request for the cake page's data, and whether it was a prefetch.
  const asked: { prefetch: boolean; at: number }[] = [];
  let tapped = 0;
  page.on("request", (r) => {
    const h = r.headers();
    if (new URL(r.url()).pathname === "/cakes/the-lothian" && h.rsc)
      asked.push({ prefetch: !!h["next-router-prefetch"], at: tapped });
  });
  await page.goto("/cakes");
  const card = page.locator("[data-cake-card]").first();
  await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
  // The full page (its own segment, not only the route) arrives once the card is in view, ahead of the tap.
  await expect
    .poll(() => asked.filter((a) => a.prefetch).length)
    .toBeGreaterThanOrEqual(2);
  await page.waitForLoadState("networkidle");
  tapped = 1;
  await card.getByRole("link").click();
  await expect(page).toHaveURL(/\/cakes\/the-lothian$/);
  await expect(page.locator("[data-card-open]")).toHaveCount(0, {
    timeout: 3000,
  });
  expect(asked.filter((a) => a.at === 1)).toEqual([]);
});

test("a slow page: the picture still leaves at once, waits where the page's picture will be, and lands when it comes", async ({
  page,
}) => {
  await page.route(/_rsc=/, async (route) => {
    if (!route.request().headers()["next-router-prefetch"])
      await new Promise((r) => setTimeout(r, 1200));
    await route.continue();
  });
  await watchFlight(page);
  await openFromCard(page);
  await expect(page.locator("[data-card-open]")).toHaveCount(0, {
    timeout: 4000,
  });
  const target = await mainPicture(page);
  const moving = (await flight(page)).frames.filter((f) => f.box);
  moving
    .at(-1)!
    .box!.forEach((v, i) =>
      expect(Math.abs(v - target.box[i])).toBeLessThan(1),
    );
  expect(target.opacity).toBe("1");
});

test("a second visit to the same cake opens out of the card again, with one picture at a time", async ({
  page,
}) => {
  await watchFlight(page);
  await openFromCard(page);
  await expect(page.locator("[data-card-open]")).toHaveCount(0, {
    timeout: 3000,
  });
  await page.goBack();
  await expect(page).toHaveURL(/\/cakes$/);
  await page
    .locator("[data-cake-card]:visible")
    .first()
    .getByRole("link")
    .click();
  await expect(page).toHaveURL(/\/cakes\/the-lothian$/);
  await expect(page.locator("[data-card-open]")).toHaveCount(1);
  await expect(page.locator("[data-card-open]")).toHaveCount(0, {
    timeout: 3000,
  });
  expect((await flight(page)).layers).toBe(1);
  expect((await mainPicture(page)).opacity).toBe("1");
});

test("Back while the picture travels: it clears away and the card is as it was", async ({
  page,
}) => {
  await page.goto("/cakes");
  const card = page.locator("[data-cake-card]").first();
  await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await card.getByRole("link").click();
  // Mid-way: the cake page is in, the picture still on its way (900 ms).
  await expect(page).toHaveURL(/\/cakes\/the-lothian$/);
  await expect(page.locator("[data-card-open]")).toHaveCount(1);
  await page.goBack();
  await expect(page).toHaveURL(/\/cakes$/);
  await expect(page.locator("[data-card-open]")).toHaveCount(0, {
    timeout: 3000,
  });
  expect(
    await page
      .locator("[data-cake-card]:visible [data-media]")
      .first()
      .evaluate((el) => getComputedStyle(el).visibility),
  ).toBe("visible");
});

test("Back from a cake page opened by its card shows the cakes where they were", async ({
  page,
}) => {
  // The page goes to its top under the white before the cake page's history entry is made: the browser would keep
  // the top as the list's place (Back opened the list at its top). The place is kept for Back instead.
  await page.goto("/cakes");
  const card = page.locator("[data-cake-card]:visible").last();
  await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(300);
  const from = await page.evaluate(() => scrollY);
  expect(from).toBeGreaterThan(200);
  await card.getByRole("link").click();
  await expect(page).toHaveURL(/\/cakes\/[a-z-]+$/);
  await expect(page.locator("[data-card-open]")).toHaveCount(0, {
    timeout: 3000,
  });
  await page.goBack();
  await expect(page).toHaveURL(/\/cakes$/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(from);
  // From here on the browser keeps the list's place itself, as usual.
  expect(await page.evaluate(() => history.scrollRestoration)).toBe("auto");
  await page.goForward();
  await expect(page).toHaveURL(/\/cakes\/[a-z-]+$/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
});

test("reduced motion: the cake page simply appears", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await watchFlight(page);
  await openFromCard(page);
  await page.waitForTimeout(300);
  expect((await flight(page)).layers).toBe(0);
  expect((await mainPicture(page)).opacity).toBe("1");
});

test("opened any other way (address, the back link): no motion", async ({
  page,
}) => {
  await page.goto("/cakes/the-lothian");
  await page.waitForTimeout(300);
  await expect(page.locator("[data-card-open]")).toHaveCount(0);
  expect((await mainPicture(page)).opacity).toBe("1");
});

test("from a list scrolled down: the cake page is put in only under the whole white, the page at its top, the header set in the page for the jump; all as before after", async ({
  page,
}) => {
  await watchFlight(page);
  await page.goto("/cakes");
  const card = page.locator("[data-cake-card]:visible").last();
  await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(200);
  await card.getByRole("link").click();
  await expect(page).toHaveURL(/\/cakes\/[a-z-]+$/);
  await expect(page.locator("[data-card-open]")).toHaveCount(0, {
    timeout: 3000,
  });
  const { frames } = await flight(page);
  const first = frames.findIndex((f) => f.path !== "/cakes");
  expect(first).toBeGreaterThan(0);
  // The jump to the top: under the whole white, before the cake page.
  const top = frames.findIndex((f) => f.y === 0);
  expect(top).toBeGreaterThan(0);
  expect(top).toBeLessThanOrEqual(first);
  // Before: the old list, where it was, the white coming up over it.
  for (const f of frames.slice(0, top)) expect(f.y).toBeGreaterThan(200);
  for (const f of frames.slice(top, first + 1)) {
    expect(f.white, `${Math.round(f.t)} ms`).toBe(1);
    expect(f.veil).toBe(1);
    expect(f.header).toBe("relative");
  }
  // After: the header held to the screen again, the page at its top.
  expect(
    await page
      .locator("[data-site-header]")
      .evaluate((el) => [el.style.cssText, getComputedStyle(el).position]),
  ).toEqual(["", "sticky"]);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});
