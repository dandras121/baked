import { expect, test, type Locator, type Page } from "@playwright/test";

// Slice 0.4: ANIM-07 / ANIM-05 by input, the input lock, reduced motion. Values: ANIMATIONS §7C, §7E.
const scaleOf = (l: Locator) =>
  l.evaluate((el) => {
    const m = getComputedStyle(el).transform;
    return m === "none" ? 1 : parseFloat(/matrix\(([^,]+)/.exec(m)![1]);
  });
const settle = (page: Page, ms = 450) => page.waitForTimeout(ms);
const centre = async (l: Locator) => {
  await l.scrollIntoViewIfNeeded();
  const b = (await l.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

test.describe("with a mouse (desktop)", () => {
  test.beforeEach(({}, testInfo) =>
    test.skip(testInfo.project.name !== "desktop"),
  );

  test("ANIM-07 hover 110 %, press 100 %, release springs to 110 % and acts on release, leave 100 %", async ({
    page,
  }) => {
    await page.goto("/dev/motion");
    const button = page.getByTestId("button");
    const { x, y } = await centre(button);
    await page.mouse.move(x, y);
    await settle(page);
    expect(await scaleOf(button)).toBeCloseTo(1.1, 2);

    await page.mouse.down();
    await settle(page, 250);
    expect(await scaleOf(button)).toBeCloseTo(1.0, 2);
    await expect(page.getByTestId("clicks")).toContainText("Clicked 0 times");

    const peak = button.evaluate(
      (el) =>
        new Promise<number>((resolve) => {
          let max = 0;
          const start = performance.now();
          const tick = () => {
            const m = getComputedStyle(el).transform;
            max = Math.max(
              max,
              m === "none" ? 1 : parseFloat(/matrix\(([^,]+)/.exec(m)![1]),
            );
            if (performance.now() - start < 400) requestAnimationFrame(tick);
            else resolve(max);
          };
          tick();
        }),
    );
    await page.mouse.up();
    await expect(page.getByTestId("clicks")).toContainText("Clicked 1 times");
    expect(await peak).toBeGreaterThan(1.105); // spring overshoot (1.115 at 150 ms)
    expect(await scaleOf(button)).toBeCloseTo(1.1, 2);

    await page.mouse.move(5, 5);
    await settle(page);
    expect(await scaleOf(button)).toBeCloseTo(1, 2);
  });

  test("at rest no text is on a layer of its own (blurred words on Windows: Bohoka 2026-12-16); grown it is, and leaves it after", async ({
    page,
  }) => {
    // Texts in an element drawn on its own layer: will-change, a transform, a filter or a background blur on it or
    // an ancestor.
    const layered = () =>
      page.evaluate(() => {
        const found: string[] = [];
        const walker = document.createTreeWalker(
          document.body,
          NodeFilter.SHOW_TEXT,
        );
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          if (
            !n.textContent?.trim() ||
            !n.parentElement?.getClientRects().length
          )
            continue;
          for (
            let a: Element | null = n.parentElement;
            a;
            a = a.parentElement
          ) {
            if (a.matches("[data-skip-link]")) break; // off screen till focused
            const cs = getComputedStyle(a);
            if (
              cs.willChange !== "auto" ||
              cs.transform !== "none" ||
              cs.filter !== "none" ||
              cs.backdropFilter !== "none"
            ) {
              found.push(n.textContent.trim().slice(0, 30));
              break;
            }
          }
        }
        return found;
      });
    for (const path of ["/", "/faq", "/cakes", "/contact", "/about"]) {
      await page.goto(path);
      await page.waitForTimeout(1500);
      expect(await layered(), path).toEqual([]);
    }
    const link = page.locator("[data-pressable=nav]").first();
    const label = link.locator("[data-pressable-content]");
    await link.hover();
    await settle(page);
    // Grown, on a layer that may fade (not one that may move, drawn once at rest size and stretched): its words are
    // drawn exactly as they are when painted with the page.
    expect(await label.evaluate((el) => el.style.willChange)).toBe("opacity");
    const box = (await link.boundingBox())!;
    const clip = {
      x: Math.floor(box.x) - 12,
      y: Math.floor(box.y) - 6,
      width: Math.ceil(box.width) + 24,
      height: Math.ceil(box.height) + 12,
    };
    const onLayer = await page.screenshot({ clip });
    await label.evaluate((el) => (el.style.willChange = ""));
    await page.waitForTimeout(300);
    const painted = await page.screenshot({ clip });
    // Pixel by pixel (the PNG bytes may differ by a rounding): at most 3 / 255 apart; stretched it was 70.
    const maxDiff = await page.evaluate(
      async ([a, b]) => {
        const load = async (b64: string) => {
          const img = new Image();
          img.src = `data:image/png;base64,${b64}`;
          await img.decode();
          const c = document.createElement("canvas");
          c.width = img.width;
          c.height = img.height;
          const x = c.getContext("2d")!;
          x.drawImage(img, 0, 0);
          return x.getImageData(0, 0, c.width, c.height).data;
        };
        const [p, q] = await Promise.all([load(a), load(b)]);
        let m = 0;
        for (let i = 0; i < p.length; i++)
          m = Math.max(m, Math.abs(p[i] - q[i]));
        return m;
      },
      [onLayer.toString("base64"), painted.toString("base64")],
    );
    expect(maxDiff).toBeLessThanOrEqual(3);
    await label.evaluate((el) => (el.style.willChange = "opacity"));
    await page.mouse.move(5, 400);
    await settle(page, 1000);
    expect(await scaleOf(label)).toBe(1);
    expect(await label.evaluate((el) => el.style.willChange)).toBe("");
  });

  test("ANIM-07 cancel: pressing, then releasing outside does nothing", async ({
    page,
  }) => {
    await page.goto("/dev/motion");
    const button = page.getByTestId("button");
    const { x, y } = await centre(button);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(5, 5);
    await page.mouse.up();
    await settle(page);
    await expect(page.getByTestId("clicks")).toContainText("Clicked 0 times");
    expect(await scaleOf(button)).toBeCloseTo(1, 2);
  });

  test("ANIM-07 desktop navigation items grow 15 %, only the label", async ({
    page,
  }) => {
    await page.goto("/dev/motion");
    const nav = page.getByTestId("nav");
    await nav.hover();
    await settle(page);
    expect(await scaleOf(nav.locator("[data-pressable-content]"))).toBeCloseTo(
      1.15,
      2,
    );
    expect(await scaleOf(nav)).toBe(1);
  });

  test("ANIM-07 row-shaped: the row box stays, its content grows", async ({
    page,
  }) => {
    await page.goto("/dev/motion");
    const row = page.getByTestId("row");
    await row.hover();
    await settle(page);
    expect(await scaleOf(row)).toBe(1);
    expect(await scaleOf(row.locator("[data-pressable-content]"))).toBeCloseTo(
      1.1,
      2,
    );
  });

  test("ANIM-05 field: hover 110 %, press back to 100 % and it stays 100 % while typing", async ({
    page,
  }) => {
    await page.goto("/dev/motion");
    const field = page.getByTestId("field");
    const { x, y } = await centre(field);
    await page.mouse.move(x, y);
    await settle(page);
    expect(await scaleOf(field)).toBeCloseTo(1.1, 2);
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.type("Mairi");
    await settle(page);
    expect(await scaleOf(field)).toBeCloseTo(1, 2);
    await expect(page.locator("#demo-field")).toBeFocused();
    await expect(page.locator("#demo-field")).toHaveValue("Mairi");
  });

  test("A§1.9 keyboard: Tab focus = hover on pressables, no scaling on fields", async ({
    page,
  }) => {
    await page.goto("/dev/motion");
    const button = page.getByTestId("button");
    await button.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(button).toBeFocused();
    await settle(page);
    expect(await scaleOf(button)).toBeCloseTo(1.1, 2);

    await page.locator("#demo-field").focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await settle(page);
    expect(await scaleOf(page.getByTestId("field"))).toBe(1);
  });

  test("A§1.5 a fast double click runs the action once", async ({ page }) => {
    await page.goto("/dev/motion");
    await page.getByTestId("locked").dblclick();
    await expect(page.getByTestId("locked-count")).toContainText("ran 1 times");
    await page.waitForTimeout(700);
    await page.getByTestId("locked").click();
    await expect(page.getByTestId("locked-count")).toContainText("ran 2 times");
  });

  test("A§1.4 reduced motion: nothing scales", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/dev/motion");
    const button = page.getByTestId("button");
    await button.hover();
    await settle(page);
    expect(await scaleOf(button)).toBe(1);
    await page.mouse.down();
    await settle(page, 200);
    expect(await scaleOf(button)).toBe(1);
    await page.mouse.up();
    await expect(page.getByTestId("clicks")).toContainText("Clicked 1 times");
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

  test("ANIM-07 press shrinks to 90 %, release springs back to 100 % and acts; no hover", async ({
    page,
  }) => {
    await page.goto("/dev/motion");
    const button = page.getByTestId("button");
    const { x, y } = await centre(button);
    const send = await touch(page);
    await send("touchStart", x, y);
    await settle(page, 250);
    expect(await scaleOf(button)).toBeCloseTo(0.9, 2);
    await expect(page.getByTestId("clicks")).toContainText("Clicked 0 times");
    await send("touchEnd");
    await expect(page.getByTestId("clicks")).toContainText("Clicked 1 times");
    await settle(page);
    expect(await scaleOf(button)).toBeCloseTo(1, 2);
  });

  test("ANIM-07 moving the finger more than 10 px cancels: no action", async ({
    page,
  }) => {
    await page.goto("/dev/motion");
    const button = page.getByTestId("button");
    const { x, y } = await centre(button);
    const send = await touch(page);
    await send("touchStart", x, y);
    await settle(page, 150);
    await send("touchMove", x + 30, y);
    await send("touchEnd");
    await settle(page);
    expect(await scaleOf(button)).toBeCloseTo(1, 2);
    await expect(page.getByTestId("clicks")).toContainText("Clicked 0 times");
  });

  test("ANIM-05 field: press 90 %, release focuses it and springs back to 100 %", async ({
    page,
  }) => {
    await page.goto("/dev/motion");
    const field = page.getByTestId("field");
    const { x, y } = await centre(field);
    const send = await touch(page);
    await send("touchStart", x, y);
    await settle(page, 250);
    expect(await scaleOf(field)).toBeCloseTo(0.9, 2);
    await send("touchEnd");
    await settle(page);
    expect(await scaleOf(field)).toBeCloseTo(1, 2);
    await expect(page.locator("#demo-field")).toBeFocused();
  });
});

test.describe("tablet with a trackpad (e.g. iPad with Magic Keyboard)", () => {
  // The device reports a touch screen (coarse pointer), but the trackpad sends mouse pointer events (A§1.9).
  test.beforeEach(({}, testInfo) =>
    test.skip(testInfo.project.name !== "tablet"),
  );

  test("ANIM-07: the trackpad cursor on a button grows it; pressing brings it back to 100 %", async ({
    page,
  }) => {
    await page.goto("/dev/motion");
    const coarse = await page.evaluate(
      () => matchMedia("(pointer: fine)").matches,
    );
    test
      .info()
      .annotations.push({ type: "pointer-fine", description: String(coarse) });
    const button = page.getByTestId("button");
    const { x, y } = await centre(button);
    await page.mouse.move(x, y);
    await settle(page);
    expect(await scaleOf(button)).toBeCloseTo(1.1, 2);
    await page.mouse.down();
    await settle(page, 250);
    expect(await scaleOf(button)).toBeCloseTo(1.0, 2);
    await page.mouse.up();
    await settle(page);
    expect(await scaleOf(button)).toBeCloseTo(1.1, 2);
    await page.mouse.move(2, 2);
    await settle(page);
    expect(await scaleOf(button)).toBeCloseTo(1, 2);
  });
});
