import { expect, test } from "@playwright/test";

// Bohoka 2026-12-16: every link and link-like button uses Home's “View the whole collection” chevron, on the
// text's middle — never a typed → or ← (src/components/ui/link-arrow.tsx).
for (const path of [
  "/",
  "/cakes",
  "/cakes/the-lothian",
  "/bespoke",
  "/gallery",
])
  test(`${path}: no typed arrows in links or buttons; every arrow is the shared chevron, 0.3 em from the words`, async ({
    page,
  }) => {
    await page.goto(path);
    // The flow has no footer: its arrow is Back one step, on the first step.
    if (path === "/bespoke") {
      await page.getByRole("button", { name: "Start enquiry" }).click();
      await expect(
        page.getByRole("button", { name: "Back one step" }),
      ).toBeVisible();
    }
    const found = await page.evaluate(() => {
      const typed = [...document.querySelectorAll("a, button")]
        .map((el) => el.textContent ?? "")
        .filter((t) => /[→←]/.test(t));
      const arrows = [
        ...document.querySelectorAll<SVGElement>(
          'span[aria-hidden] > svg[viewBox="0 0 3.9 6.8"]',
        ),
      ]
        .filter((svg) => svg.getBoundingClientRect().width > 0)
        .map((svg) => {
          const wrap = svg.parentElement!;
          const host = wrap.parentElement!;
          const back = wrap.hasAttribute("data-back");
          const texts = [...host.childNodes].filter(
            (n) => n.nodeType === 3 && n.textContent!.trim(),
          );
          const r = document.createRange();
          r.setStart(texts[0], 0);
          const last = texts.at(-1)!;
          r.setEnd(last, last.textContent!.length);
          const rects = [...r.getClientRects()];
          const t = back ? rects[0] : rects.at(-1)!;
          const a = svg.getBoundingClientRect();
          const em = parseFloat(getComputedStyle(wrap).fontSize);
          return {
            gap: (back ? t.left - a.right : a.left - t.right) / em,
            height: a.height / em,
          };
        });
      return { typed, arrows };
    });
    expect(found.typed).toEqual([]);
    expect(found.arrows.length).toBeGreaterThan(0);
    for (const a of found.arrows) {
      expect(a.gap).toBeGreaterThan(0.24);
      expect(a.gap).toBeLessThan(0.36);
      expect(a.height).toBeCloseTo(0.48, 1);
    }
  });
