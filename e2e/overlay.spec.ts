import { expect, test, type Page } from "@playwright/test";

// Slice 0.5b: notices (ANIM-19), dialog (ANIM-12), bottom sheet (ANIM-13), SITE-FLOWS §0.6.
const dialog = (page: Page) =>
  page.getByRole("dialog", { name: "Leave the cake plain?" });
const kindOf = (page: Page) =>
  dialog(page).evaluate((el) =>
    el.className.includes("sheet") ? "sheet" : "dialog",
  );
const settled = (page: Page) =>
  page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running"),
  );

test.describe("with a mouse and keyboard", () => {
  test.beforeEach(({}, testInfo) =>
    test.skip(testInfo.project.name !== "desktop"),
  );

  test("opens as a centred dialog; focus inside; Tab stays inside; Esc closes and focus returns", async ({
    page,
  }) => {
    await page.goto("/dev/components");
    const opener = page.getByTestId("open-auto");
    await opener.click();
    await expect(dialog(page)).toBeVisible();
    expect(await kindOf(page)).toBe("dialog");
    await settled(page);
    await expect(
      page.getByRole("button", { name: "Yes, keep it plain" }),
    ).toBeFocused();
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(
        () => !!document.activeElement?.closest("dialog"),
      );
      const onPage = await page.evaluate(
        () =>
          !!document.activeElement?.closest("main") &&
          !document.activeElement?.closest("dialog"),
      );
      expect(inside || !onPage).toBe(true); // never on the page behind
    }
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test("§0.6 opens over the page at the current scroll position, the page does not scroll, and it comes back the same", async ({
    page,
  }) => {
    await page.goto("/dev/components");
    const opener = page.getByTestId("open-auto");
    await opener.scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => window.scrollY);
    await opener.click();
    await settled(page);
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
    await page.mouse.click(5, 5); // the scrim
    await expect(dialog(page)).toBeHidden();
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
  });

  test("the dialog pops in (480 ms: from 0.86, a touch past its size, settles; Bohoka 2026-12-16) and goes out in 160 ms (ANIM-12); an action closes it", async ({
    page,
  }) => {
    await page.goto("/dev/components");
    await page.getByTestId("open-auto").click();
    const pop = await page.waitForFunction(() => {
      const a = document
        .getAnimations()
        .find(
          (x) => (x.effect as KeyframeEffect).getTiming().duration === 480,
        );
      if (!a) return null;
      const k = (a.effect as KeyframeEffect).getKeyframes();
      return k.map((f) => String(f.transform));
    });
    const frames = (await pop.jsonValue()) as string[];
    expect(frames[0]).toContain("scale(0.86)");
    expect(frames.some((t) => /scale\(1\.0\d+\)/.test(t))).toBe(true); // the overshoot
    expect(frames.at(-1)).toBe("none");
    await settled(page);
    await page.getByRole("button", { name: "Add a message" }).click();
    const closing = await page.evaluate(() =>
      document
        .getAnimations()
        .map((a) => (a.effect as KeyframeEffect).getTiming().duration),
    );
    expect(closing).toContain(160);
    await expect(dialog(page)).toBeHidden();
    await expect(page.getByTestId("answer")).toHaveText(
      "You chose: Add a message",
    );
  });

  test("A§1.4 reduced motion: it appears and goes at once", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/dev/components");
    await page.getByTestId("open-auto").click();
    await expect(dialog(page)).toBeVisible();
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
  });

  test("ANIM-19 notice: appears as an alert in words, and goes", async ({
    page,
  }) => {
    await page.goto("/dev/components");
    const box = page.getByTestId("declined");
    await expect(box.getByRole("alert")).toHaveCount(0);
    await page.getByTestId("toggle-notice").click();
    await expect(box.getByRole("alert")).toContainText(
      "Your bank declined the payment",
    );
    await page.getByTestId("toggle-notice").click();
    await expect(box.getByRole("alert")).toHaveCount(0);
  });
});

test.describe("with touch (phone)", () => {
  test.beforeEach(({}, testInfo) =>
    test.skip(testInfo.project.name !== "phone"),
  );

  const touch = async (page: Page) => {
    const cdp = await page.context().newCDPSession(page);
    return (type: "touchStart" | "touchMove" | "touchEnd", x = 0, y = 0) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x, y }],
      });
  };

  const openByTouch = async (page: Page) => {
    await page.goto("/dev/components");
    const opener = page.getByTestId("open-auto");
    await opener.scrollIntoViewIfNeeded();
    await opener.tap();
    await expect(dialog(page)).toBeVisible();
    await settled(page);
  };

  test("opens as a bottom sheet floating 12 px off the screen's edges (Bohoka 2026-12-13)", async ({
    page,
  }) => {
    await openByTouch(page);
    expect(await kindOf(page)).toBe("sheet");
    const panel = (await dialog(page)
      .locator("h2")
      .locator("..")
      .boundingBox())!;
    const viewport = page.viewportSize()!;
    expect(panel.width).toBe(viewport.width - 24);
    expect(Math.round(panel.x)).toBe(12);
    expect(Math.round(panel.y + panel.height)).toBe(viewport.height - 12);
  });

  test("ANIM-13: the way in starts on the sheet layout, at the bottom, from the first frame (no jump at the end)", async ({
    page,
  }) => {
    // Record the layout at the moment each animation is created: started on the centred dialog layout, iOS Safari
    // played the whole way in mid-screen and then jumped down (Bohoka 2026-12-10).
    await page.addInitScript(() => {
      const seen: { kind: string | null; gap: number }[] = [];
      (window as unknown as { seen: typeof seen }).seen = seen;
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        const d = this.closest("dialog");
        if (d && this.parentElement === d && !this.matches("[class*=scrim]")) {
          const el = this as HTMLElement;
          seen.push({
            kind: d.getAttribute("data-kind"),
            // Panel bottom against the dialog bottom, without transforms.
            gap: d.clientHeight - (el.offsetTop + el.offsetHeight),
          });
        }
        return animate.apply(this, args);
      };
    });
    await openByTouch(page);
    const seen = await page.evaluate(
      () => (window as unknown as { seen: unknown[] }).seen,
    );
    expect(seen.length).toBeGreaterThan(0);
    expect(seen[0]).toEqual({ kind: "sheet", gap: 12 });
  });

  test("ANIM-13: every frame of the way in rises from below the screen to the bottom edge; never higher, no jump at the end", async ({
    page,
  }) => {
    // From the moment showModal() runs, the panel's top and bottom and the veil are read on every frame
    // (Bohoka's iPhone videos 2026-12-10: the sheet rose in mid-screen, then jumped down when the slide ended).
    await page.addInitScript(() => {
      type Frame = {
        t: number;
        top: number;
        bottom: number;
        veilBottom: number;
        scroll: number;
      };
      const frames: Frame[] = [];
      const made: { what: string; frame: number; keyframes?: string }[] = [];
      const w = window as unknown as { frames2: Frame[]; made: typeof made };
      w.frames2 = frames;
      w.made = made;
      let frame = 0;
      const show = HTMLDialogElement.prototype.showModal;
      const watch = (d: HTMLDialogElement) => {
        made.push({ what: "showModal", frame });
        const t0 = performance.now();
        const tick = () => {
          frame++;
          const panel = d.querySelector("h2")?.parentElement;
          const veil = d.firstElementChild;
          if (panel && veil) {
            const r = panel.getBoundingClientRect();
            frames.push({
              t: performance.now() - t0,
              top: r.top,
              bottom: r.bottom,
              veilBottom: veil.getBoundingClientRect().bottom,
              scroll: d.scrollTop,
            });
          }
          if (performance.now() - t0 < 700) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      };
      HTMLDialogElement.prototype.showModal = function (
        this: HTMLDialogElement,
      ) {
        show.call(this);
        watch(this);
      };
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        if (this.parentElement?.matches("dialog") && this.querySelector("h2"))
          made.push({
            what: "slide",
            frame,
            keyframes: JSON.stringify(args[0]),
          });
        return animate.apply(this, args);
      };
    });
    await openByTouch(page);
    await page.waitForTimeout(800);
    const { frames, made } = await page.evaluate(() => {
      const w = window as unknown as {
        frames2: {
          t: number;
          top: number;
          bottom: number;
          veilBottom: number;
          scroll: number;
        }[];
        made: { what: string; frame: number; keyframes?: string }[];
      };
      return { frames: w.frames2, made: w.made };
    });
    const height = page.viewportSize()!.height;
    // The modal clips, it never scrolls: in WebKit (every iPhone browser) a `hidden` modal scrolled itself to the
    // focused button while the panel waited below, so the panel was drawn in place, rose past it and jumped back
    // (Bohoka's iPhone videos 2026-12-10/11; measured in WebKit 2026-12-11: scrollTop 202 = the panel's height).
    expect(
      await page.evaluate(
        () =>
          getComputedStyle(document.querySelector("dialog[data-overlay]")!)
            .overflowY,
      ),
    ).toBe("clip");
    expect(frames.every((f) => f.scroll === 0)).toBe(true);
    const rest = frames[frames.length - 1];
    expect(Math.round(rest.bottom)).toBe(height - 12); // it floats 12 px above the edge
    expect(frames.length).toBeGreaterThan(10);
    // Starts below the screen.
    expect(frames[0].top).toBeGreaterThanOrEqual(height - 1);
    // The pop (Bohoka 2026-12-16): it rises a few pixels past its place and settles back — at most 6 px higher,
    // and down again only after that highest point: no jump at the end.
    const peak = frames.reduce((k, f, i) => (f.top < frames[k].top ? i : k), 0);
    expect(frames[peak].top).toBeGreaterThanOrEqual(rest.top - 6.5);
    for (let i = 1; i < frames.length; i++) {
      if (i <= peak)
        expect(frames[i].top).toBeLessThanOrEqual(frames[i - 1].top + 0.5);
      else expect(frames[i].top).toBeGreaterThanOrEqual(frames[i - 1].top - 0.5);
      // The veil always covers the whole screen.
      expect(Math.round(frames[i].veilBottom)).toBe(height);
    }
    // The slide is made only once the modal has been on screen for a couple of frames.
    const shown = made.find((x) => x.what === "showModal")!;
    const slide = made.find((x) => x.what === "slide")!;
    expect(slide.frame - shown.frame).toBeGreaterThanOrEqual(2);
    // The drop is the panel's own height in pixels: exact numbers at both ends of the slide.
    expect(slide.keyframes).toMatch(/translateY\(\d+(\.\d+)?px\)/);
    expect(slide.keyframes).not.toContain("%");
  });

  test("ANIM-13: a short drag springs back; a drag past a third closes", async ({
    page,
  }) => {
    await openByTouch(page);
    const panel = (await dialog(page)
      .locator("h2")
      .locator("..")
      .boundingBox())!;
    const send = await touch(page);
    const x = panel.x + panel.width / 2;
    const y = panel.y + 12;
    await send("touchStart", x, y);
    for (let dy = 4; dy <= 20; dy += 4) await send("touchMove", x, y + dy);
    await page.waitForTimeout(100);
    await send("touchEnd");
    await settled(page);
    await expect(dialog(page)).toBeVisible();

    await send("touchStart", x, y);
    for (let dy = 10; dy <= panel.height * 0.6; dy += 10) {
      await send("touchMove", x, y + dy);
      await page.waitForTimeout(16);
    }
    await send("touchEnd");
    await expect(dialog(page)).toBeHidden();
  });
});
