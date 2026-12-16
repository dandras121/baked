import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Slice 3.5: the cake page media (§5.1, UI-08, ANIM-22). The seed gives The Lothian 3 sample photos and the
// synthetic video as item 3; Bramble & Cream one photo; the other cakes none.
const isPhone = (name: string) => name === "phone";
const stage = (page: Page) => page.locator("[data-item]:not([hidden])");

test("the cake's own lines: back link, name, description, From", async ({
  page,
}) => {
  await page.goto("/cakes/the-lothian");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "The Lothian",
  );
  await expect(page.getByText("From £185")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "← Back to the range" }),
  ).toHaveAttribute("href", "/cakes");
});

test("desktop and tablet: ‹ › under the picture stop at the ends, the dashes choose and mark the active one; no thumbnails (Bohoka 2026-12-10)", async ({
  page,
}, testInfo) => {
  test.skip(isPhone(testInfo.project.name), "phone swipes");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/cakes/the-lothian");
  const prev = page.getByRole("button", { name: "Previous photo or video" });
  const next = page.getByRole("button", { name: "Next photo or video" });
  await expect(prev).toBeDisabled();
  await expect(stage(page).locator("img")).toHaveAttribute(
    "alt",
    "Sample photo 1 of The Lothian",
  );
  await next.click();
  await expect(stage(page).locator("img")).toHaveAttribute(
    "alt",
    "Sample photo 2 of The Lothian",
  );
  await expect(
    page.getByRole("group", { name: "Choose a photo or video" }),
  ).toHaveCount(0);
  const dash = page.getByRole("button", { name: "Photo or video 4 of 4" });
  await dash.click();
  await expect(next).toBeDisabled();
  await expect(dash).toHaveAttribute("aria-current", "true");
  // The picture is at least the drawn 384, ‹ the dashes › sit under it, and the whole picture with its controls
  // fits the first screen (Bohoka 2026-12-16: „férjen el a kép a képernyőn”).
  const pic = (await stage(page).boundingBox())!;
  expect(pic.width).toBeGreaterThanOrEqual(384);
  for (const b of [prev, next, dash]) {
    const r = (await b.boundingBox())!;
    expect(r.y).toBeGreaterThan(pic.y + pic.height);
    expect(r.y + r.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  }
  // The drawn 49 × 27 buttons have a 44 × 44 hit area around them (hit-44).
  for (const b of [prev, next]) {
    const hit = await b.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const a = getComputedStyle(el, "::after");
      return [
        Math.max(r.width, parseFloat(a.width)),
        Math.max(r.height, parseFloat(a.height)),
      ];
    });
    expect(hit[0]).toBeGreaterThanOrEqual(43.9);
    expect(hit[1]).toBeGreaterThanOrEqual(43.9);
  }
});

test("ANIM-22: a change cross-fades in 240 ms", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "one browser is enough");
  await page.addInitScript(() => {
    const w = window as unknown as { __anims: string[] };
    w.__anims = [];
    const original = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      const o = (options ?? {}) as KeyframeAnimationOptions;
      w.__anims.push(`${o.duration} ${o.easing ?? "linear"}`);
      return original.call(this, frames, options);
    };
  });
  await page.goto("/cakes/the-lothian");
  await page.getByRole("button", { name: "Next photo or video" }).click();
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { __anims: string[] }).__anims),
    )
    .toContain("240 cubic-bezier(0.65, 0, 0.35, 1)");
});

test("the video plays muted and looping while active; a tap unmutes; moving on stops it", async ({
  page,
}, testInfo) => {
  await page.goto("/cakes/the-lothian");
  const phone = isPhone(testInfo.project.name);
  await page.getByRole("button", { name: "Photo or video 3 of 4" }).click();
  const scope = phone ? page.locator("[data-slide]:not([inert])") : stage(page);
  const video = scope.locator("video").first();
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => !v.paused), {
      timeout: 5000,
    })
    .toBe(true);
  expect(
    await video.evaluate((v: HTMLVideoElement) => [
      v.muted,
      v.loop,
      v.controls,
    ]),
  ).toEqual([true, true, false]);
  await scope.getByRole("button", { name: /^Unmute/ }).click();
  expect(await video.evaluate((v: HTMLVideoElement) => v.muted)).toBe(false);
  await scope.getByRole("button", { name: /^Mute/ }).click();
  expect(await video.evaluate((v: HTMLVideoElement) => v.muted)).toBe(true);
  // Moving on stops it.
  if (phone)
    await page.getByRole("button", { name: "Photo or video 4 of 4" }).click();
  else await page.getByRole("button", { name: "Next photo or video" }).click();
  // Moving on stops it: no video plays anywhere on the page.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.querySelectorAll("video")].filter((v) => !v.paused)
            .length,
      ),
    )
    .toBe(0);
});

test("reduced motion: the video shows a play button and does not autoplay", async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/cakes/the-lothian");
  const phone = isPhone(testInfo.project.name);
  if (phone)
    await page.getByRole("button", { name: "Photo or video 3 of 4" }).click();
  else
    await page.getByRole("button", { name: "Next photo or video" }).click({
      clickCount: 1,
    });
  if (!phone)
    await page.getByRole("button", { name: "Next photo or video" }).click();
  const scope = phone ? page.locator("[data-slide]:not([inert])") : stage(page);
  const play = scope.getByRole("button", { name: /^Play/ });
  await expect(play).toBeVisible();
  await page.waitForTimeout(600);
  expect(
    await scope
      .locator("video")
      .first()
      .evaluate((v: HTMLVideoElement) => v.paused),
  ).toBe(true);
  await play.click();
  await expect
    .poll(() =>
      scope
        .locator("video")
        .first()
        .evaluate((v: HTMLVideoElement) => !v.paused),
    )
    .toBe(true);
});

test("phone: swipe row with dashes and the hint; a swipe moves the dashes", async ({
  page,
}, testInfo) => {
  test.skip(!isPhone(testInfo.project.name), "phone only");
  await page.goto("/cakes/the-lothian");
  await expect(
    page.getByText("Swipe left or right for more photos and videos"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Photo or video 1 of 4" }),
  ).toHaveAttribute("aria-current", /true|step/);
  await page.locator("[data-row]").evaluate((r) => {
    r.scrollTo({ left: r.clientWidth, behavior: "instant" });
  });
  await expect(
    page.getByRole("button", { name: "Photo or video 2 of 4" }),
  ).toHaveAttribute("aria-current", /true|step/);
});

test("a one-photo cake has no arrows, thumbnails, dashes or hint", async ({
  page,
}) => {
  await page.goto("/cakes/bramble-and-cream");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Bramble & Cream",
  );
  await expect(
    page.getByRole("button", { name: /photo or video/i }),
  ).toHaveCount(0);
  await expect(page.getByText("Swipe left or right")).toHaveCount(0);
  await expect(
    page.locator("img[alt='Sample photo of Bramble & Cream']").first(),
  ).toBeAttached();
});

test("a cake without photos shows the placeholder and no controls", async ({
  page,
}) => {
  await page.goto("/cakes/wee-beastie");
  await expect(
    page.getByRole("button", { name: /photo or video/i }),
  ).toHaveCount(0);
  await expect(page.locator("[class*=placeholder]").first()).toBeAttached();
  // The placeholder is seen at every width in the picture's shape: the phone's drawn 384 × 471 (§0.6), square on
  // the tablet and desktop (Bohoka 2026-12-16).
  const shown = await page
    .getByRole("region", { name: /Photos and videos of/ })
    .evaluate((media) => {
      const box = [...media.querySelectorAll("[class*=placeholder]")]
        .map((el) => el.getBoundingClientRect())
        .find((r) => r.width > 0 && r.height > 0);
      return box ? box.height / box.width : 0;
    });
  if (page.viewportSize()!.width < 768) expect(shown).toBeGreaterThan(1.2);
  else expect(shown).toBeCloseTo(1, 2);
});

test("axe: no violations; screenshots", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/cakes/the-lothian");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath(`${testInfo.project.name}_cake-page.png`),
    fullPage: true,
  });
});

test("a photo is a button that opens it large in the middle of the screen; a touch of growth under a cursor; ‹ › and the arrow keys step; Esc closes and the focus comes back (Bohoka 2026-12-16)", async ({
  page,
}, testInfo) => {
  await page.goto("/cakes/the-lothian");
  const open = page
    .getByRole("button", { name: /open large/ })
    .filter({ visible: true })
    .first();
  await expect(open).toBeVisible();
  if (testInfo.project.name === "desktop") {
    await open.hover();
    await expect
      .poll(() =>
        open.evaluate(
          (el) =>
            getComputedStyle(el.closest("[data-picture-frame]")!).transform,
        ),
      )
      .toBe("matrix(1.02, 0, 0, 1.02, 0, 0)");
  }
  const touch = testInfo.project.name !== "desktop";
  await (touch ? open.tap() : open.click());
  const big = page.getByRole("dialog", { name: "The Lothian" });
  await expect(big).toBeVisible();
  // No caption bar or gallery button here.
  await expect(big.getByRole("link")).toHaveCount(0);
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running"),
  );
  // The photo on the page stays away under the veil while it is open (Bohoka 2026-12-16).
  expect(
    await open.evaluate(
      (el) => getComputedStyle(el.closest("[data-picture-frame]")!).opacity,
    ),
  ).toBe("0");
  // Large, and in the middle of the screen.
  const box = (await page
    .locator("dialog[open] [class*=photo]")
    .first()
    .boundingBox())!;
  const vp = page.viewportSize()!;
  expect(box.width).toBeGreaterThan(Math.min(vp.width - 40, 360));
  expect(Math.abs(box.x + box.width / 2 - vp.width / 2)).toBeLessThan(2);
  await expect(big.getByText("Photo 1 of 3")).toBeAttached();
  await page.keyboard.press("ArrowRight");
  await expect(big.getByText("Photo 2 of 3")).toBeAttached();
  await page.keyboard.press("Escape");
  await expect(big).toHaveCount(0);
  // The page followed: photo 2 shows, and its button has the focus.
  await expect(
    page
      .getByRole("button", {
        name: /Sample photo 2 of The Lothian — open large/,
      })
      .filter({ visible: true }),
  ).toBeFocused();
  // Opened by a click or a tap: the focus comes back without the ring (Bohoka 2026-12-16).
  const back = page
    .getByRole("button", { name: /Sample photo 2 of The Lothian — open large/ })
    .filter({ visible: true });
  const ring = () => back.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(await ring()).toBe("none");
  // Opened with the keyboard: the ring shows when it comes back.
  await back.press("Enter");
  await expect(page.getByRole("dialog", { name: "The Lothian" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(back).toBeFocused();
  expect(await ring()).not.toBe("none");
});
