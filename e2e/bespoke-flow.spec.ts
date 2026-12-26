import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { connect } from "../src/db/client";
import { enquiries, mailSends } from "../src/db/schema";
import { signIn } from "./admin-helpers";

// The new bespoke enquiry, desktop first (Bohoka 2026-12-16): /bespoke from 1120 px since slice B8b (answer 3A).
// B1: “Let's get started” (the pictures pop in round the page once it has opened) and the first step sliding in
// from the right with the step indicator.
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "desktop first");
});

const tiles = (page: Page) => page.locator("[data-intro-tile]");

/** The flow's design pixel (--u) and where its 1280 frame starts, measured with a probe in the flow. */
const frame = (page: Page) =>
  page.evaluate(() => {
    const host =
      document.querySelector<HTMLElement>("[data-body]") ??
      document.querySelector<HTMLElement>("[data-step]")!;
    const probe = document.createElement("div");
    probe.style.cssText =
      "position:absolute;width:calc(1000 * var(--u));height:0;visibility:hidden";
    host.appendChild(probe);
    const u = probe.getBoundingClientRect().width / 1000;
    probe.remove();
    return { u, x: (document.documentElement.clientWidth - 1280 * u) / 2 };
  });
const IDEA = "The cake as you imagined it.";

/** A step's button (next-button.tsx): its words change (“fill me in first!”, a ring, a tick, the step's own words). */
const stepButton = (page: Page) => page.locator("button[data-face]");

test("Let's get started: words and button, then the pictures pop in round the page", async ({
  page,
}) => {
  await page.goto("/bespoke");
  await expect(
    page.getByRole("heading", { level: 1, name: "Let’s get started!" }),
  ).toBeVisible();
  await expect(
    page.getByText(/we will figure it out\s*step by step/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Start enquiry" }),
  ).toBeVisible();
  await expect(tiles(page)).toHaveCount(6);
  // Each one pops a little after the one before it: down the left side, then up the right side.
  const delays = await page.evaluate(async () => {
    const all = [
      ...document.querySelectorAll<HTMLElement>("[data-intro-tile]"),
    ];
    for (let i = 0; i < 200 && !all[5].getAnimations().length; i++)
      await new Promise((r) => requestAnimationFrame(r));
    return all.map((t) => {
      const a = t.getAnimations()[0];
      const timing = a?.effect?.getComputedTiming();
      return timing ? [Number(timing.delay), Number(timing.duration)] : null;
    });
  });
  expect(delays.every(Boolean)).toBe(true);
  const starts = delays.map((d) => d![0]);
  for (let i = 1; i < starts.length; i++)
    expect(starts[i]).toBeGreaterThan(starts[i - 1]);
  expect(starts[5] + delays[5]![1]).toBeLessThan(1000);
  // In the end every picture shows.
  await expect
    .poll(() =>
      tiles(page).evaluateAll((els) =>
        els.every(
          (t) =>
            getComputedStyle(t).opacity === "1" &&
            getComputedStyle(t.firstElementChild!).opacity === "1",
        ),
      ),
    )
    .toBe(true);
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
});

test("Start enquiry: the first step slides in from the right with the step indicator", async ({
  page,
}) => {
  await page.goto("/bespoke");
  await page.getByRole("button", { name: "Start enquiry" }).click();
  const title = page.getByRole("heading", { level: 1, name: "The occasion." });
  await expect(title).toBeFocused();
  const slide = await page.evaluate(() => {
    const now = document.querySelector("[data-step] > :not([inert])")!;
    const a = now.getAnimations()[0];
    const kf =
      a?.effect instanceof KeyframeEffect ? a.effect.getKeyframes() : [];
    return {
      first: String(kf[0]?.transform ?? ""),
      ms: Number(a?.effect?.getComputedTiming().duration),
    };
  });
  expect(slide.first).toMatch(/^translateX\(\d+px\)$/);
  expect(slide.ms).toBeLessThan(1000);
  const steps = page.getByRole("navigation", { name: "Enquiry steps" });
  await expect(steps.getByRole("listitem")).toHaveCount(7);
  await expect(steps.locator('[aria-current="step"]')).toContainText(
    "Occasion",
  );
  // The intro goes once covered.
  await expect(page.getByRole("button", { name: "Start enquiry" })).toHaveCount(
    0,
  );
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
});

test("reduced motion: the pictures show at once and the step changes at once", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/bespoke");
  await expect(
    page.getByRole("button", { name: "Start enquiry" }),
  ).toBeVisible();
  // (once the page's code is ready: they show at once, with no pop)
  await expect
    .poll(() =>
      tiles(page).evaluateAll((els) =>
        els.every(
          (t) =>
            !t.getAnimations().length &&
            getComputedStyle(t.firstElementChild!).opacity === "1",
        ),
      ),
    )
    .toBe(true);
  await page.getByRole("button", { name: "Start enquiry" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "The occasion." }),
  ).toBeFocused();
  await expect(page.getByRole("button", { name: "Start enquiry" })).toHaveCount(
    0,
  );
  expect(
    await page.evaluate(
      () =>
        document.querySelector("[data-step]")!.getAnimations({ subtree: true })
          .length,
    ),
  ).toBe(0);
});

// B2: The occasion.
async function toOccasion(page: Page) {
  // (a refresh keeps the enquiry in the tab: each walk starts afresh)
  if (page.url().startsWith("http"))
    await page.evaluate(() => sessionStorage.clear());
  await page.goto("/bespoke");
  await page.getByRole("button", { name: "Start enquiry" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "The occasion." }),
  ).toBeFocused();
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running"),
  );
}

const cards = (page: Page) =>
  page.getByRole("group", { name: "The occasion." }).getByRole("button");

test("The occasion: four cards; pointing at one grows it, zooms its picture and plays its joke on the title", async ({
  page,
}) => {
  await toOccasion(page);
  await expect(cards(page)).toHaveText([
    "Wedding",
    "Kid’s party",
    "For adults",
    /^Something\s+else\.\.\.$/,
  ]);
  const title = page.getByRole("heading", { level: 1, name: "The occasion." });
  for (const [name, id] of [
    ["Wedding", "wedding"],
    ["Kid’s party", "kids"],
    ["For adults", "adults"],
    [/Something/, "else"],
  ] as const) {
    const card = cards(page).filter({ hasText: name });
    await card.hover();
    await expect(page.locator(`[data-hover="${id}"]`)).toHaveCount(1);
    // The card grows (ANIM-07) and its picture zooms 10 %.
    await expect
      .poll(() =>
        card.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a),
      )
      .toBeGreaterThan(1.05);
    await expect
      .poll(() =>
        card
          .locator("img")
          .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a),
      )
      .toBeCloseTo(1.1, 2);
    await page.mouse.move(5, 790);
    await expect(page.locator("[data-hover]")).toHaveCount(0);
  }
  // Each joke: Wedding's look with the bride, the party look, the moustache, the question mark.
  await cards(page).filter({ hasText: "Wedding" }).hover();
  await expect
    .poll(() =>
      title
        .locator("[class*=weddingLayer]")
        .evaluate((el) => getComputedStyle(el).opacity),
    )
    .toBe("1");
  await expect(title.locator("[class*=weddingLayer] svg")).toBeVisible();
  await cards(page).filter({ hasText: "For adults" }).hover();
  await expect
    .poll(() =>
      title
        .locator("[class*=adultsLayer] svg")
        .evaluate((el) => getComputedStyle(el).opacity),
    )
    .toBe("1");
  // …and the whole title takes the card name's ink.
  await expect
    .poll(() =>
      title
        .locator("[class*=adultsLayer]")
        .evaluate((el) => getComputedStyle(el).opacity),
    )
    .toBe("1");
  const ink = await cards(page)
    .filter({ hasText: "For adults" })
    .locator("[class*=label]")
    .evaluate((el) => getComputedStyle(el).color);
  expect(
    await title
      .locator("[class*=adultsLayer] span")
      .evaluateAll((els) => [
        ...new Set(
          els
            .filter((e) => e.style.color)
            .map((e) => getComputedStyle(e).color),
        ),
      ]),
  ).toEqual([ink]);
  await cards(page).filter({ hasText: "Something" }).hover();
  await expect
    .poll(() =>
      title
        .locator("[class*=qmark]")
        .evaluate((el) => getComputedStyle(el).opacity),
    )
    .toBe("1");
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
});

test("choosing an occasion: written into the indicator, the step leaves, the next one pops up", async ({
  page,
}) => {
  await toOccasion(page);
  await cards(page).filter({ hasText: "Something" }).click();
  const steps = page.getByRole("navigation", { name: "Enquiry steps" });
  await expect(steps.locator('li[data-state="done"]')).toContainText(
    "Just because ✦",
  );
  await expect(steps.locator('[aria-current="step"]')).toContainText(
    "When & how many",
  );
  const next = page.getByRole("heading", {
    level: 1,
    name: "For when and for how many?",
  });
  await expect(next).toBeFocused();
  await expect(cards(page)).toHaveCount(0);
  // (the next step's question marks wave on and on: wait for the rest)
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) =>
          a.playState !== "running" ||
          a.effect?.getComputedTiming().endTime === Infinity,
      ),
  );
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
});

test("the occasion by keyboard, and with reduced motion at once", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await toOccasion(page);
  await page.keyboard.press("Tab");
  await expect(cards(page).first()).toBeFocused();
  await expect(page.locator('[data-hover="wedding"]')).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { level: 1, name: "For when and for how many?" }),
  ).toBeFocused();
  await expect(
    page
      .getByRole("navigation", { name: "Enquiry steps" })
      .locator('li[data-state="done"]'),
  ).toContainText("Wedding");
  expect(
    await page.evaluate(
      () =>
        document
          .querySelector("[data-step]")!
          .getAnimations({ subtree: true })
          .filter((a) => a.playState === "running").length,
    ),
  ).toBe(0);
});

async function toWhen(page: Page) {
  await toOccasion(page);
  await cards(page).filter({ hasText: "Something" }).click();
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "For when and for how many?",
    }),
  ).toBeFocused();
}

const sentence = (page: Page) =>
  page.getByRole("button", {
    name: /^For (how many|\d+) (people|person) on (which day|[\d.]+)\s?\. (Fill|Change) it/,
  });

test("When and how many: the sentence button waves its question marks; a second later the hint and its arrow come", async ({
  page,
}) => {
  await toWhen(page);
  const arrived = Date.now();
  await expect(
    page.getByText(
      "you can give an approximate date if you’re not sure of something",
    ),
  ).toBeVisible();
  await expect(sentence(page)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "fill me in first!" }),
  ).toBeVisible();

  // The six question marks wave in reading order: the same 13 % grow, each a little later than the one before.
  const waves = await sentence(page).evaluate((el) =>
    el
      .getAnimations({ subtree: true })
      .filter((a) => /wave/.test((a as CSSAnimation).animationName))
      .map((a) => ({
        delay: Number(a.effect!.getTiming().delay),
        x: (a.effect as KeyframeEffect).target!.getBoundingClientRect().x,
      })),
  );
  expect(waves).toHaveLength(6);
  const byX = [...waves].sort((a, b) => a.x - b.x).map((w) => w.delay);
  expect(byX).toEqual([...byX].sort((a, b) => a - b));
  expect(new Set(byX).size).toBe(6);

  // The hint waits till the parts have popped up, then a second more.
  const step = page.locator("[data-body='2'] > div");
  await expect(step).not.toHaveAttribute("data-hint");
  await expect(step).toHaveAttribute("data-hint", "true", { timeout: 4000 });
  expect(Date.now() - arrived).toBeGreaterThan(1000);
  // While the arrow draws itself its head rides the line's growing end: the tip stays on the window's edge.
  const ride = await step.evaluate(
    (el) =>
      new Promise<number[]>((done) => {
        const clip = el.querySelector<HTMLElement>("[class*=arrowClip]")!;
        const head = el.querySelector<SVGPathElement>(
          "[class*=arrowHead] path",
        )!;
        const off: number[] = [];
        const t0 = performance.now();
        const frame = () => {
          const edge = clip.getBoundingClientRect().left;
          const tip = new DOMPoint(0.499, 116.469).matrixTransform(
            head.getScreenCTM()!,
          );
          const seen = Number(getComputedStyle(head.parentElement!).opacity);
          const svg = clip.querySelector("svg")!.getBoundingClientRect();
          // (only while the line is part drawn: its window between its two ends)
          if (seen > 0.99 && edge > svg.left + 2 && edge < svg.right - 2)
            off.push(Math.round(Math.abs(tip.x - edge)));
          if (performance.now() - t0 < 1200) requestAnimationFrame(frame);
          else done(off);
        };
        frame();
      }),
  );
  expect(ride.length).toBeGreaterThan(5);
  expect(Math.max(...ride)).toBeLessThanOrEqual(3);
  // The arrow has drawn itself (its window and the arrow inside are back at rest), and the words wobble now and then.
  await expect
    .poll(() =>
      step
        .locator("[class*=arrowClip]")
        .evaluate((el) => [
          getComputedStyle(el).transform,
          getComputedStyle(el.querySelector("svg")!).transform,
        ]),
    )
    .toEqual(["none", "none"]);
  const hintAnimations = await step
    .locator("[class*=hintWords]")
    .evaluate((el) =>
      el.getAnimations().map((a) => (a as CSSAnimation).animationName),
    );
  expect(hintAnimations.join()).toMatch(/wobble/);

  // The sentence is one button: it grows as every button does (ANIM-07).
  await sentence(page).hover();
  await expect
    .poll(() =>
      sentence(page).evaluate(
        (el) => new DOMMatrix(getComputedStyle(el).transform).a,
      ),
    )
    .toBeGreaterThan(1.05);
  await page.mouse.move(5, 790);

  const axe = await new AxeBuilder({ page })
    .include("[data-body='2']")
    .analyze();
  expect(axe.violations).toEqual([]);
});

test("When and how many with reduced motion: the hint and arrow are simply there, nothing moves", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await toWhen(page);
  const step = page.locator("[data-body='2'] > div");
  await expect(step).toHaveAttribute("data-hint", "true", { timeout: 500 });
  expect(
    await step.evaluate(
      (el) =>
        el
          .getAnimations({ subtree: true })
          .filter((a) => a.playState === "running").length,
    ),
  ).toBe(0);
  expect(
    await step
      .locator("[class*=arrowClip]")
      .evaluate((el) => getComputedStyle(el).transform),
  ).toBe("none");
});

/** Picks the first day that can be chosen in the shown month; returns it as the sentence writes it (31.12.26). */
async function pickDay(page: Page) {
  const day = page
    .getByRole("dialog", { name: "When?" })
    .locator("[data-shown] label[data-state=available]")
    .first();
  const iso = await day.locator("input").getAttribute("value");
  await day.click();
  const [y, m, d] = iso!.split("-");
  return `${d}.${m}.${y.slice(2)}`;
}

test("filling the sentence: For how many? (0 is no answer), then When?, written into the sentence and the indicator", async ({
  page,
}) => {
  await toWhen(page);
  await sentence(page).click();
  const many = page.getByRole("dialog", { name: "For how many?" });
  await expect(many).toBeVisible();
  const slider = many.getByRole("slider", { name: "How many people" });
  await expect(slider).toBeFocused();
  await expect(slider).toHaveAttribute("max", "150");
  // 0 is where it starts, and no answer: the button says so and keeps the popup open.
  await many.getByRole("button", { name: "That’s my answer" }).click();
  await expect(many.getByRole("alert")).toHaveText(
    /Not kept yet: slide to about how many people/,
  );
  await expect(many).toBeVisible();
  await slider.fill("24");
  await expect(many.locator("output")).toHaveText("24");
  await expect(many.locator("[role=alert]")).toBeEmpty();
  expect(
    (await new AxeBuilder({ page }).include("dialog[open]").analyze())
      .violations,
  ).toEqual([]);
  await many.getByRole("button", { name: "That’s my answer" }).click();

  // When? follows by itself; the day takes the focus.
  const when = page.getByRole("dialog", { name: "When?" });
  await expect(when).toBeVisible();
  await expect(many).toBeHidden();
  await expect(when.locator("input:focus")).toHaveCount(1);
  await when.getByRole("button", { name: "Dial that!" }).click();
  await expect(when.getByRole("alert")).toHaveText(
    /Not kept yet: pick the day in the calendar/,
  );
  const short = await pickDay(page);
  // A day inside the bespoke lead time keeps the calm §7.1 line under the calendar.
  await expect(when.locator("#calendar-caption")).toHaveText(
    /very soon for a bespoke cake/,
  );
  expect(
    (await new AxeBuilder({ page }).include("dialog[open]").analyze())
      .violations,
  ).toEqual([]);
  await when.getByRole("button", { name: "Dial that!" }).click();
  await expect(when).toBeHidden();

  // The answers are in the sentence; the focus is back on it; the hint has gone.
  await expect(sentence(page)).toBeFocused();
  await expect(sentence(page)).toHaveText(
    `For 24 people on ${short}.. Change it.`,
  );
  await expect(page.locator("[data-answer]")).toHaveCount(2);
  await expect(page.locator("[data-body='2'] > div")).not.toHaveAttribute(
    "data-hint",
  );

  await page
    .getByRole("button", { name: "let’s talk about your idea" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: IDEA }),
  ).toBeFocused();
  await expect(
    page.getByRole("navigation", { name: "Enquiry steps" }),
  ).toContainText(
    new RegExp(`Step 2, done:\\s*24 people · ${short.replace(/\./g, "\\.")}`),
  );
});

test("let’s talk about your idea opens the first blank still without an answer, round and round", async ({
  page,
}) => {
  await toWhen(page);
  // (the step's button: it says “fill me in first!” till the sentence is full)
  const go = stepButton(page);
  await expect(go).toHaveText("fill me in first!");
  await go.click();
  const many = page.getByRole("dialog", { name: "For how many?" });
  await expect(many).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(many).toBeHidden();
  await go.click();
  await expect(many).toBeVisible();
  await many.getByRole("slider").fill("8");
  await many.getByRole("button", { name: "That’s my answer" }).click();
  const when = page.getByRole("dialog", { name: "When?" });
  await expect(when).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(when).toBeHidden();
  // The people are kept; the day is still missing, so the button asks for it.
  await expect(sentence(page)).toContainText("For 8 people on");
  await go.click();
  await expect(when).toBeVisible();
  await pickDay(page);
  await when.getByRole("button", { name: "Dial that!" }).click();
  await go.click();
  await expect(
    page.getByRole("heading", { level: 1, name: IDEA }),
  ).toBeFocused();
});

test("the step's button: “fill me in first!” shakes when pressed early; the last answer turns it into a spinning ring, a tick, then the step's words, the pill following each", async ({
  page,
}) => {
  await toWhen(page);
  const go = stepButton(page);
  await expect(go).toHaveText("fill me in first!");
  await expect(go).toHaveAttribute("data-face", "wait");
  const early = (await go.boundingBox())!.width;
  await go.click();
  // It shakes (translate and rotate, so the press keeps its transform), then the first blank opens.
  expect(
    await go.evaluate((el) =>
      el
        .getAnimations()
        .some((a) =>
          JSON.stringify((a.effect as KeyframeEffect).getKeyframes()).includes(
            "translate",
          ),
        ),
    ),
  ).toBe(true);
  const many = page.getByRole("dialog", { name: "For how many?" });
  await expect(many).toBeVisible();
  await many.getByRole("slider").fill("8");
  await many.getByRole("button", { name: "That’s my answer" }).click();
  await pickDay(page);
  await page.getByRole("button", { name: "Dial that!" }).click();
  // The last answer: the pill draws in to a circle with a spinning ring (half a second), then a tick (a narrow
  // pill), then the step's own words (a wide one).
  await expect(go).toHaveAttribute("data-face", "load");
  await expect
    .poll(async () => {
      const r = (await go.boundingBox())!;
      return Math.round(r.width - r.height);
    })
    .toBe(0);
  expect(
    await go.evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .some((a) => /spin/.test((a as CSSAnimation).animationName)),
    ),
  ).toBe(true);
  await expect(go).toHaveAttribute("data-face", "tick", { timeout: 1000 });
  const tick = (await go.boundingBox())!.width;
  expect(tick).toBeLessThan(early - 40);
  // The pill's ends move from where they were while its width settles (transform only).
  expect(
    await go.evaluate(
      (el) =>
        el.querySelectorAll("span").length > 0 &&
        el.getAnimations({ subtree: true }).length > 0,
    ),
  ).toBe(true);
  await expect(go).toHaveAttribute("data-face", "go", { timeout: 2000 });
  await expect(go).toHaveText("let’s talk about your idea");
  expect((await go.boundingBox())!.width).toBeGreaterThan(tick + 100);
});

test("the step's button with reduced motion: no shake, no tick, the words change at once", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await toWhen(page);
  const go = stepButton(page);
  await go.click();
  const many = page.getByRole("dialog", { name: "For how many?" });
  await expect(many).toBeVisible({ timeout: 300 });
  await many.getByRole("slider").fill("8");
  await many.getByRole("button", { name: "That’s my answer" }).click();
  await pickDay(page);
  await page.getByRole("button", { name: "Dial that!" }).click();
  await expect(go).toHaveAttribute("data-face", "go");
  await expect(go).toHaveText("let’s talk about your idea");
});

test("filling the sentence with reduced motion: When? follows at once", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await toWhen(page);
  await sentence(page).click();
  const many = page.getByRole("dialog", { name: "For how many?" });
  await many.getByRole("slider").fill("1");
  await many.getByRole("button", { name: "That’s my answer" }).click();
  await expect(page.getByRole("dialog", { name: "When?" })).toBeVisible({
    timeout: 300,
  });
  await pickDay(page);
  await page.getByRole("button", { name: "Dial that!" }).click();
  await expect(sentence(page)).toContainText("For 1 person on");
});

// B4: “The cake as you imagined it.” (1868:14613): the idea in words and up to three reference pictures.
async function toIdea(page: Page) {
  await page.setExtraHTTPHeaders({
    "x-forwarded-for": `10.4.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250) + 1}`,
  });
  await toWhen(page);
  await sentence(page).click();
  const many = page.getByRole("dialog", { name: "For how many?" });
  await many.getByRole("slider").fill("12");
  await many.getByRole("button", { name: "That’s my answer" }).click();
  await pickDay(page);
  await page.getByRole("button", { name: "Dial that!" }).click();
  await page
    .getByRole("button", { name: "let’s talk about your idea" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: IDEA }),
  ).toBeFocused();
}
const idea = (page: Page) => page.getByRole("textbox", { name: "Your idea" });
/** Where an element is once it has stopped moving (the lift's spring runs frame by frame, not as an animation). */
async function settledBox(el: Locator) {
  let last = (await el.boundingBox())!;
  for (let i = 0; i < 40; i++) {
    await el.page().waitForTimeout(80);
    const now = (await el.boundingBox())!;
    if (
      Math.abs(now.x - last.x) < 0.2 &&
      Math.abs(now.y - last.y) < 0.2 &&
      Math.abs(now.width - last.width) < 0.2
    )
      return now;
    last = now;
  }
  return last;
}
/** Writes into a text box and lets it go again (it is lifted while written in: the page behind waits). */
async function write(page: Page, field: Locator, text: string) {
  await field.fill(text);
  await field.blur();
  await expect(page.locator("html[data-lifted]")).toHaveCount(0);
}
const moveOn = (page: Page) => stepButton(page);
const steps = (page: Page) =>
  page.getByRole("navigation", { name: "Enquiry steps" });

test("Your idea: the box, the headings and three scattered picture cards, where Figma puts them; empty, it does not move on", async ({
  page,
}) => {
  await toIdea(page);
  await expect(idea(page)).toHaveAttribute(
    "placeholder",
    "Write your thoughts into sentences...",
  );
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "If you have pictures as references",
    }),
  ).toBeVisible();
  await expect(page.getByText("you can share them here")).toBeVisible();
  const add = page.getByRole("button", { name: "Add a picture" });
  await expect(add).toHaveCount(3);
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
      .every((a) => a.playState !== "running"),
  );
  // Positions on the 1280 frame, in its design pixels (the frame fits the screen's height: 1280 × 800 draws it × 0.946).
  const f = await frame(page);
  const box = (await page
    .locator("[data-body] [data-writable]:has(textarea)")
    .boundingBox())!;
  expect(Math.round((box.x - f.x) / f.u)).toBe(69);
  expect(Math.round(box.width / f.u)).toBe(434);
  expect(Math.round(box.height / f.u)).toBe(246);
  const cards = await add.evaluateAll((els) =>
    els.map((e) => {
      const li = e.closest("li")!;
      return { rotate: getComputedStyle(li).rotate, w: li.offsetWidth };
    }),
  );
  expect(cards.map((c) => c.rotate)).toEqual(["10deg", "none", "-10deg"]);
  for (const c of cards) expect(Math.round(c.w / f.u)).toBe(129);
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);

  await moveOn(page).click();
  await expect(page.locator("#bx-idea-problem")).toHaveText(
    "Not moved on yet: write a few words about the cake, or add a picture.",
  );
  await expect(idea(page)).toBeFocused();
  await page.keyboard.type("A ");
  await expect(page.locator("#bx-idea-problem")).toBeEmpty();
});

test("Your idea in words: the indicator shows its start, the next step comes", async ({
  page,
}) => {
  await toIdea(page);
  await write(
    page,
    idea(page),
    "Three tiers of lemon sponge with wild flowers, pale lilac icing",
  );
  await moveOn(page).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Taste" }),
  ).toBeFocused();
  await expect(steps(page)).toContainText(
    /Step 3, done:\s*Three tiers of lemon…/,
  );
});

test("Your idea: the button turns only once the words are given (Enter or leaving the box), not at the first letter", async ({
  page,
}) => {
  await toIdea(page);
  const go = stepButton(page);
  await idea(page).focus();
  await page.keyboard.type("Three tiers");
  await page.waitForTimeout(400);
  await expect(go).toHaveAttribute("data-face", "wait");
  // Shift+Enter is a new line, still not given.
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("lilac icing");
  await expect(idea(page)).toHaveValue("Three tiers\nlilac icing");
  await expect(go).toHaveAttribute("data-face", "wait");
  // Enter gives them: the ring, the tick, the step's words; the box lets go (a tablet's keyboard closes).
  await page.keyboard.press("Enter");
  await expect(idea(page)).toHaveValue("Three tiers\nlilac icing");
  await expect(idea(page)).not.toBeFocused();
  await expect(go).toHaveAttribute("data-face", "load");
  await expect(go).toHaveAttribute("data-face", "go", { timeout: 2500 });
  // Emptied, it waits again; written and left (a tap elsewhere), it turns again.
  await idea(page).fill("");
  await expect(go).toHaveAttribute("data-face", "wait");
  await idea(page).fill("Chocolate");
  await page.waitForTimeout(300);
  await expect(go).toHaveAttribute("data-face", "wait");
  await idea(page).blur();
  await expect(go).toHaveAttribute("data-face", "load");
});

test("Your idea: pressing the button with words not yet given goes on, no shake", async ({
  page,
}) => {
  await toIdea(page);
  await idea(page).focus();
  await page.keyboard.type("Lemon and elderflower");
  // (a click that leaves the box focused: the words are not given yet)
  await expect(stepButton(page)).toHaveAttribute("data-face", "wait");
  await stepButton(page).dispatchEvent("click");
  // No shake (a sideways move); the press's own spring (ANIM-07, a scale) may still be settling.
  expect(
    await stepButton(page).evaluate(
      (el) =>
        el
          .getAnimations()
          .filter((a) =>
            JSON.stringify(
              (a.effect as KeyframeEffect).getKeyframes(),
            ).includes("translate"),
          ).length,
    ),
  ).toBe(0);
  await expect(page.locator("#bx-idea-problem")).toBeEmpty();
  await expect(
    page.getByRole("heading", { level: 1, name: "Taste" }),
  ).toBeFocused();
});

test("Your idea as a picture only: it uploads into the first card and counts in the indicator", async ({
  page,
}) => {
  await toIdea(page);
  const buffer = await sharp({
    create: { width: 1200, height: 900, channels: 3, background: "#c9a0dc" },
  })
    .jpeg()
    .toBuffer();
  await page
    .locator('[data-body] input[type="file"]')
    .setInputFiles({ name: "lilac.jpg", mimeType: "image/jpeg", buffer });
  await moveOn(page).click();
  // It waits for the upload, then goes on by itself.
  await expect(
    page.getByRole("heading", { level: 1, name: "Taste" }),
  ).toBeFocused({ timeout: 15000 });
  await expect(steps(page)).toContainText(/Step 3, done:\s*1 picture/);
});

test("Your idea with reduced motion: everything is simply there", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await toIdea(page);
  expect(
    await page.evaluate(
      () =>
        document.getAnimations().filter((a) => a.playState === "running")
          .length,
    ),
  ).toBe(0);
  await expect(page.getByRole("button", { name: "Add a picture" })).toHaveCount(
    3,
  );
  await write(page, idea(page), "Chocolate");
  await moveOn(page).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Taste" }),
  ).toBeFocused();
});

// B5: “The taste.” (1890:14538): three sentences to fill, each with its popup, and a note for Linda.
async function toTaste(page: Page) {
  await toIdea(page);
  await write(page, idea(page), "Lilac and gold");
  await moveOn(page).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "The taste." }),
  ).toBeFocused();
}
const line = (page: Page, name: RegExp) => page.getByRole("button", { name });
const SPONGE = /^A .*sponge/;
const FILLING = /^with .*filling/;
const AVOID = /^and .*to avoid/;

test("The taste: Which sponge?, Which filling?, Anything to avoid? fill the sentences; Continue goes round, then on", async ({
  page,
}) => {
  await toTaste(page);
  await expect(
    page.getByRole("textbox", { name: "Notes for Linda" }),
  ).toHaveAttribute("placeholder", "Some notes I want to leave here...");
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
      .every((a) => a.playState !== "running"),
  );
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);

  // The sponge: no answer is not kept; one pill, Done writes it in, the focus comes back.
  await line(page, SPONGE).click();
  const sponge = page.getByRole("dialog", { name: "Which sponge?" });
  await expect(sponge).toBeVisible();
  await expect(sponge).toContainText("pick one — or let Linda choose");
  await sponge.getByRole("button", { name: "Done" }).click();
  await expect(sponge.getByRole("alert")).toHaveText(
    /Not kept yet: pick a sponge/,
  );
  await sponge.getByRole("button", { name: "Chocolate" }).click();
  await sponge.getByRole("button", { name: "Vanilla", exact: true }).click();
  await expect(
    sponge.getByRole("button", { name: "Chocolate" }),
  ).toHaveAttribute("aria-pressed", "false");
  expect(
    (await new AxeBuilder({ page }).include("dialog[open]").analyze())
      .violations,
  ).toEqual([]);
  await sponge.getByRole("button", { name: "Done" }).click();
  await expect(sponge).toBeHidden();
  await expect(line(page, SPONGE)).toBeFocused();
  await expect(page.locator("[data-answer=sponge]")).toHaveText("vanilla");

  // Continue asks for the first sentence still empty: the filling. Not sure yet keeps the marks, as an answer.
  const go = stepButton(page);
  await go.click();
  const filling = page.getByRole("dialog", { name: "Which filling?" });
  await filling.getByRole("button", { name: "Not sure yet" }).click();
  await filling.getByRole("button", { name: "Done" }).click();
  await expect(page.locator("[data-answer=filling]")).toHaveText(/\?\?\?/);
  await expect(line(page, FILLING)).toHaveAccessibleName(/not sure yet/);

  // What to avoid: several; anything but Nothing needs the consent box; Nothing clears the others.
  await go.click();
  const avoid = page.getByRole("dialog", { name: "Anything to avoid?" });
  await expect(avoid).toContainText(
    /My kitchen also handles .* — tell me in your notes how strict it needs to be\./,
  );
  const consent = avoid.getByRole("checkbox", {
    name: "I agree to Linda using this to make my cake safely.",
  });
  await expect(consent).toHaveCount(0);
  await avoid.getByRole("button", { name: "Nuts" }).click();
  await avoid.getByRole("button", { name: "Dairy" }).click();
  await expect(consent).not.toBeChecked();
  await avoid.getByRole("button", { name: "Done" }).click();
  await expect(avoid).toContainText(/Not kept yet: tick the box/);
  await avoid.getByRole("button", { name: "Nothing" }).click();
  await expect(consent).toHaveCount(0);
  await expect(avoid.getByRole("button", { name: "Nuts" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await avoid.getByRole("button", { name: "Nuts" }).click();
  await avoid.getByRole("button", { name: "Dairy" }).click();
  await consent.check({ force: true });
  expect(
    (await new AxeBuilder({ page }).include("dialog[open]").analyze())
      .violations,
  ).toEqual([]);
  await avoid.getByRole("button", { name: "Done" }).click();
  await expect(page.locator("[data-answer=avoid]")).toHaveText("nuts & dairy");

  await write(
    page,
    page.getByRole("textbox", { name: "Notes for Linda" }),
    "No alcohol please",
  );
  await go.click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Where & how much?" }),
  ).toBeFocused();
  await expect(steps(page)).toContainText(/Step 4, done:\s*Vanilla · Not sure/);
});

test("The taste: a long answer grows its sentence sideways, clear of the note, never smaller", async ({
  page,
}) => {
  await toTaste(page);
  const pickFilling = async (name: string) => {
    await line(page, FILLING).click();
    const filling = page.getByRole("dialog", { name: "Which filling?" });
    await filling.getByRole("button", { name, exact: true }).click();
    await filling.getByRole("button", { name: "Done" }).click();
    await expect(page.locator("[data-answer=filling]")).toHaveText(
      name.toLowerCase(),
    );
    // (away from the sentence: pointing at it grows it, ANIM-07)
    await page.mouse.move(5, 5);
    await page.waitForTimeout(600);
  };
  await pickFilling("Salted caramel");
  const f = await frame(page);
  const note = (await page
    .locator("[data-body] [data-writable]:has(textarea)")
    .boundingBox())!;
  const l = line(page, FILLING);
  const box = (await l.boundingBox())!;
  // Bohoka 2026-12-17: the type stays as drawn (80), the line starts 24 past the note and runs right.
  expect(
    await l.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
  ).toBeCloseTo(80 * f.u, 0);
  await expect(l).toHaveAttribute("data-wide", "");
  expect(box.x).toBeGreaterThan(note.x + note.width);
  expect(box.x + box.width).toBeLessThanOrEqual(f.x + 1240 * f.u + 1);
  // Wider than the room to the right too: only then a little smaller, still clear of the note and the edge.
  await pickFilling("Raspberry & cream");
  const wide = (await line(page, FILLING).boundingBox())!;
  expect(wide.x).toBeGreaterThan(note.x + note.width);
  expect(wide.x + wide.width).toBeLessThanOrEqual(f.x + 1240 * f.u + 1);
  // A short answer stays centred.
  await expect(line(page, SPONGE)).not.toHaveAttribute("data-wide", "");
  // Surprise me: Linda’s choice of sponge, without the “A”.
  await line(page, SPONGE).click();
  const sponge = page.getByRole("dialog", { name: "Which sponge?" });
  await sponge.getByRole("button", { name: "Surprise me" }).click();
  await sponge.getByRole("button", { name: "Done" }).click();
  await expect(line(page, /^Linda’s choice of sponge/)).toBeVisible();
});

test("The taste with reduced motion: no marks wave, answers simply appear", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await toTaste(page);
  expect(
    await page.evaluate(
      () =>
        document.getAnimations().filter((a) => a.playState === "running")
          .length,
    ),
  ).toBe(0);
  await line(page, SPONGE).click();
  await page.getByRole("button", { name: "Lemon", exact: true }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator("[data-answer=sponge]")).toHaveText("lemon");
  expect(
    await page.evaluate(
      () =>
        document.getAnimations().filter((a) => a.playState === "running")
          .length,
    ),
  ).toBe(0);
});

// B6: “Where & how much?” (1892:14603): bring it (“To ???.” and Where to?) or collect it; the budget slider.
async function toWhere(page: Page) {
  await toTaste(page);
  for (const [l, pill] of [
    [SPONGE, "Vanilla"],
    [FILLING, "Salted caramel"],
    [AVOID, "Nothing"],
  ] as const) {
    await line(page, l).click();
    await page.getByRole("button", { name: pill, exact: true }).click();
    await page.getByRole("button", { name: "Done" }).click();
  }
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Where & how much?" }),
  ).toBeFocused();
}
const toSentence = (page: Page) =>
  page.getByRole("button", { name: /^To .* (Fill|Change) it/ });
const budget = (page: Page) =>
  page.getByRole("slider", { name: "What’s your budget?" });

test("Where & how much: To ???. opens Where to?, the district is checked live, the place is written in", async ({
  page,
}) => {
  await toWhere(page);
  await expect(
    page.getByText("free delivery around Edinburgh & the Lothians"),
  ).toBeVisible();
  await expect(budget(page)).toHaveAttribute(
    "aria-valuetext",
    "not answered yet",
  );
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
      .every((a) => a.playState !== "running"),
  );
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);

  // Going on without a place: the button says so, shakes, then asks for it (4A).
  await expect(stepButton(page)).toHaveText("fill me in first!");
  await stepButton(page).click();
  const where = page.getByRole("dialog", { name: "Where to?" });
  await expect(where).toBeVisible();
  const field = where.getByRole("textbox", { name: "Where to" });
  await expect(field).toBeFocused();
  await where.getByRole("button", { name: "Done" }).click();
  await expect(where.getByRole("alert")).toHaveText(
    /Not kept yet: write where the cake should go/,
  );
  await field.fill("Glasgow G1 1AA");
  await expect(where.locator("#bx-where-check")).toHaveText(
    "G1 — outside my delivery area",
  );
  await expect(where).toContainText(
    "Further away? Send it anyway — I’ll tell you what’s possible.",
  );
  await field.fill("Hopetoun House, EH30 9SL");
  await expect(where.locator("#bx-where-check")).toHaveText(
    "EH30 — inside my free delivery area",
  );
  expect(
    (await new AxeBuilder({ page }).include("dialog[open]").analyze())
      .violations,
  ).toEqual([]);
  await where.getByRole("button", { name: "Done" }).click();
  await expect(where).toBeHidden();
  await expect(toSentence(page)).toBeFocused();
  await expect(page.locator("[data-answer=where]")).toHaveText(
    "Hopetoun House, EH30 9SL",
  );
  await expect(
    page.getByRole("button", { name: "Bring it to me" }),
  ).toHaveAttribute("aria-pressed", "true");
  // The long place is set smaller, clear of the budget.
  await page.mouse.move(5, 5);
  const box = (await toSentence(page).boundingBox())!;
  const money = (await page
    .getByRole("heading", { name: "What’s your budget?" })
    .boundingBox())!;
  expect(box.x + box.width).toBeLessThan(money.x);

  // The budget: £50 steps with the keys; under the minimum the line turns playful, never a block.
  await budget(page).focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  await expect(budget(page)).toHaveAttribute("aria-valuetext", "£150");
  await expect(page.locator("#bx-budget-line")).toHaveText(
    /^ooh, a cosy budget! My cakes usually start at £160/,
  );
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#bx-budget-line")).toHaveText(
    "just a guide — I’ll tell you honestly what’s possible",
  );
  await budget(page).fill("100000");
  await expect(page.locator("output[for=bx-budget-slider]")).toHaveText(
    "£1,000",
  );

  await page
    .getByRole("button", { name: "Let’s get to know each other" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Nice to meet you." }),
  ).toBeFocused();
  await expect(steps(page)).toContainText(/Step 5, done:\s*To EH30 · £1,000/);
});

test("Where & how much: collecting needs no place; the budget untouched goes as not answered", async ({
  page,
}) => {
  await toWhere(page);
  await page
    .getByRole("button", { name: "I’ll collect it from Linda" })
    .click();
  await expect(page.getByText(/I’ll collect it in Winchburgh\./)).toBeVisible();
  await expect(page.getByText(/free delivery around/)).toHaveCount(0);
  await page
    .getByRole("button", { name: "Let’s get to know each other" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Nice to meet you." }),
  ).toBeFocused();
  await expect(steps(page)).toContainText(/Step 5, done:\s*Collect/);
});

test("Where & how much with reduced motion: the marks are still", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await toWhere(page);
  expect(
    await page.evaluate(
      () =>
        document.getAnimations().filter((a) => a.playState === "running")
          .length,
    ),
  ).toBe(0);
});

// B7: “Nice to meet you.” (1893:14646): the name and a way to reach them, never skipped.
async function toAbout(page: Page) {
  await toWhere(page);
  await page
    .getByRole("button", { name: "I’ll collect it from Linda" })
    .click();
  await page
    .getByRole("button", { name: "Let’s get to know each other" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Nice to meet you." }),
  ).toBeFocused();
}
const NAME = /^Hi, I’m/;
const REACH = /^Reach me at/;

test("Nice to meet you: summary shakes the missing blank and opens it; the name and the e-mail are written in", async ({
  page,
}) => {
  await toAbout(page);
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
      .every((a) => a.playState !== "running"),
  );
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);

  const summary = stepButton(page);
  await expect(summary).toHaveText("fill me in first!");
  await summary.click();
  // The marks shake first, then “Your name?” opens.
  await expect(page.locator("[data-shake]")).toHaveCount(1);
  const name = page.getByRole("dialog", { name: "Your name?" });
  await expect(name).toBeVisible();
  await expect(page.locator("[data-shake]")).toHaveCount(0);
  const field = name.getByRole("textbox", { name: "Full name" });
  await expect(field).toBeFocused();
  await field.fill("M");
  await name.getByRole("button", { name: "Done" }).click();
  await expect(name).toContainText(
    "Add your name — between 2 and 80 characters.",
  );
  expect(
    (await new AxeBuilder({ page }).include("dialog[open]").analyze())
      .violations,
  ).toEqual([]);
  await field.fill("Mairi Sinclair");
  await field.press("Enter");
  await expect(name).toBeHidden();
  await expect(page.getByRole("button", { name: NAME })).toBeFocused();
  await expect(page.locator("[data-answer=name]")).toHaveText("Mairi Sinclair");

  await summary.click();
  const reach = page.getByRole("dialog", { name: "How can I reach you?" });
  await expect(reach).toBeVisible();
  await reach.getByRole("button", { name: "Done" }).click();
  await expect(reach).toContainText(
    "Add an email address or a phone number so I can reply.",
  );
  await reach.getByRole("textbox", { name: "Email" }).fill("mairi@example");
  await reach.getByRole("button", { name: "Done" }).click();
  await expect(reach).toContainText("That email address does not look right");
  await reach
    .getByRole("textbox", { name: "Email" })
    .fill("mairi@example.co.uk");
  await reach
    .getByRole("button", { name: "I’d rather talk it through on the phone" })
    .click();
  await reach.getByRole("button", { name: "Done" }).click();
  await expect(reach).toContainText("Add a phone number so I can ring you");
  await reach.getByRole("textbox", { name: "Phone" }).fill("07700 900 000");
  expect(
    (await new AxeBuilder({ page }).include("dialog[open]").analyze())
      .violations,
  ).toEqual([]);
  await reach.getByRole("button", { name: "Done" }).click();
  await expect(reach).toBeHidden();
  await expect(page.locator("[data-answer=contact]")).toHaveText(
    "mairi@example.co.uk",
  );

  await summary.click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Your cake" }),
  ).toBeFocused();
  await expect(steps(page)).toContainText(/Step 6, done:\s*Mairi Sinclair/);
});

test("Nice to meet you: a phone alone is written in; with reduced motion nothing shakes", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await toAbout(page);
  await page.getByRole("button", { name: REACH }).click();
  const reach = page.getByRole("dialog", { name: "How can I reach you?" });
  await reach.getByRole("textbox", { name: "Phone" }).fill("07700 900 000");
  await reach.getByRole("button", { name: "Done" }).click();
  await expect(page.locator("[data-answer=contact]")).toHaveText(
    "07700 900 000",
  );
  await stepButton(page).click();
  await expect(page.getByRole("dialog", { name: "Your name?" })).toBeVisible({
    timeout: 300,
  });
  expect(
    await page.evaluate(
      () =>
        document.getAnimations().filter((a) => a.playState === "running")
          .length,
    ),
  ).toBe(0);
});

async function toSummary(page: Page) {
  await toAbout(page);
  await page.getByRole("button", { name: NAME }).click();
  const name = page.getByRole("dialog", { name: "Your name?" });
  await name.getByRole("textbox", { name: "Full name" }).fill("Mairi Sinclair");
  await name.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: REACH }).click();
  const reach = page.getByRole("dialog", { name: "How can I reach you?" });
  await reach
    .getByRole("textbox", { name: "Email" })
    .fill("mairi@example.co.uk");
  await reach.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "summary" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Your cake." }),
  ).toBeFocused();
}
const bit = (page: Page, key: string) => page.locator(`[data-answer=${key}]`);
const settled = (page: Page) =>
  page.waitForFunction(() =>
    document
      .getAnimations()
      .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
      .every((a) => a.playState !== "running"),
  );

test("Your cake: the summary reads every answer, open ones as ???; tapping one goes to its step and comes back", async ({
  page,
}) => {
  // The whole enquiry, then three changes: longer than one step's test.
  test.slow();
  await toSummary(page);
  await settled(page);
  const sentence = page.locator("p", { has: bit(page, "occasion") });
  await expect(bit(page, "occasion")).toHaveText(/^just because ✦/);
  await expect(bit(page, "people")).toHaveText(/^12 people/);
  await expect(sentence).toContainText("cake for 12 people");
  await expect(bit(page, "sponge")).toHaveText(/^vanilla/);
  await expect(bit(page, "filling")).toHaveText(/^salted caramel/);
  await expect(bit(page, "avoid")).toHaveText(/^nothing/);
  await expect(sentence).toContainText("to avoid, collected in");
  // The budget was never moved: an open answer, still tappable.
  await expect(bit(page, "budget")).toHaveAccessibleName(
    "not answered yet — fill it in",
  );
  await expect(page.getByText(/^plus/)).toHaveText(
    "plus your idea — change it",
  );
  await expect(page.getByText(/^I’ll reply to/)).toHaveText(
    "I’ll reply to mairi@example.co.uk — change it within 24 hours. Nothing is booked or paid yet.",
  );
  await expect(steps(page)).toContainText("Mairi Sinclair");
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);
  for (const key of ["occasion", "filling", "budget"]) {
    const box = (await bit(page, key).boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
  }

  // A taste answer: back on The taste., with its answers; Continue comes straight back.
  await bit(page, "filling").click();
  await expect(
    page.getByRole("heading", { level: 1, name: "The taste." }),
  ).toBeFocused();
  await expect(page.locator("[data-answer=sponge]")).toHaveText("vanilla");
  // The steps after it keep their answers on the indicator.
  await expect(steps(page)).toContainText("Mairi Sinclair");
  await line(page, FILLING).click();
  await page.getByRole("button", { name: "Lemon curd", exact: true }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Your cake." }),
  ).toBeFocused();
  await expect(bit(page, "filling")).toHaveText(/^lemon curd/);

  // The open budget: Where & how much?, the slider; back with the amount.
  await bit(page, "budget").click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Where & how much?" }),
  ).toBeFocused();
  await expect(
    page.getByRole("button", { name: "I’ll collect it from Linda" }),
  ).toHaveAttribute("aria-pressed", "true");
  await budget(page).fill("25000");
  await page
    .getByRole("button", { name: "Let’s get to know each other" })
    .click();
  await expect(bit(page, "budget")).toHaveText(/^£250/);

  // The e-mail: Nice to meet you, with both answers in.
  await page.getByRole("button", { name: /^mairi@example\.co\.uk/ }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Nice to meet you." }),
  ).toBeFocused();
  await expect(page.locator("[data-answer=name]")).toHaveText("Mairi Sinclair");
  await page.getByRole("button", { name: "summary" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Your cake." }),
  ).toBeFocused();
});

test("Your cake: back on the idea, the words are there again; with reduced motion nothing waves", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await toSummary(page);
  expect(
    await page.evaluate(
      () =>
        document.getAnimations().filter((a) => a.playState === "running")
          .length,
    ),
  ).toBe(0);
  await bit(page, "idea").click();
  await expect(
    page.getByRole("heading", { level: 1, name: IDEA }),
  ).toBeFocused();
  await expect(idea(page)).toHaveValue("Lilac and gold");
  await write(page, idea(page), "Lilac and gold, three tiers");
  await moveOn(page).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Your cake." }),
  ).toBeFocused();
  await expect(steps(page)).toContainText("Lilac and gold, three…");
});

// Bohoka 2026-12-26: the new flow end to end with the admin — sent here, read in Enquiries, turned into an order.
test("sent from the flow, Linda reads it in Enquiries and Turn into an order fills in the form from it", async ({
  page,
}) => {
  test.slow();
  await toSummary(page);
  await page.getByRole("button", { name: "Send it to Linda" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Thank you!" }),
  ).toBeFocused({ timeout: 15_000 });
  await page.getByRole("button", { name: "Summary" }).click();
  const meta = await page.getByText(/^Enquiry BBL-/).textContent();
  const ref = /BBL-\d{4}-E-\d+/.exec(meta ?? "")![0];
  try {
    await signIn(page, "Linda");
    // The list: its row, New, the answers' line.
    await page.goto("/admin/enquiries");
    const row = page.locator(`a[href="/admin/enquiries/${ref}"]`);
    await expect(row).toContainText("Mairi Sinclair");
    await expect(row).toContainText("Just because");
    // The detail: every answer of the flow.
    await row.click();
    await expect(page).toHaveURL(new RegExp(`/admin/enquiries/${ref}$`));
    const asked = page.getByRole("region", { name: /what they asked for/i });
    for (const [label, value] of [
      ["Occasion", "Just because"],
      ["People", "12 people"],
      ["Where", "Collect from Linda"],
      ["Sponge", "Vanilla"],
      ["Filling", "Salted caramel"],
    ])
      await expect(
        asked.locator("div", { has: page.locator("dt", { hasText: label }) }),
      ).toContainText(value);
    await expect(page.getByText("Lilac and gold")).toBeVisible();
    // Turn into an order: filled in from it.
    await page.getByRole("link", { name: "Turn into an order" }).click();
    await expect(page).toHaveURL(
      new RegExp(`/admin/orders/new\\?from=${ref}$`),
    );
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
      "Mairi Sinclair",
    );
    await expect(page.getByLabel("Email", { exact: true })).toHaveValue(
      "mairi@example.co.uk",
    );
    await expect(page.getByLabel("Serves", { exact: true })).toHaveValue("12");
    await expect(page.getByLabel("What it is", { exact: true })).toHaveValue(
      "Lilac and gold — Vanilla sponge · Salted caramel filling",
    );
    await expect(page.getByRole("radio", { name: "Collection" })).toBeChecked();
  } finally {
    const { db, close } = connect();
    try {
      await db.delete(mailSends).where(eq(mailSends.key, `enquiry:${ref}:6`));
      await db.delete(enquiries).where(eq(enquiries.reference, ref));
    } finally {
      await close();
    }
  }
});

test("Send it to Linda: saved with its answers, e-mail 6 queued without the words typed, Your enquiry reads them all", async ({
  page,
}) => {
  test.slow();
  await toSummary(page);
  await page.getByRole("button", { name: "Send it to Linda" }).click();
  // Done in place (1894:14738): the indicator is one line with “Done!”, the thank-you, then the mascot peeks in.
  await expect(
    page.getByRole("heading", { level: 1, name: "Thank you!" }),
  ).toBeFocused({ timeout: 15_000 });
  await expect(page).toHaveURL(/\/bespoke$/);
  await expect(steps(page)).toHaveText(/All steps done:\s*Done!/);
  await expect(
    page.getByText("for trusting me with your dream cake"),
  ).toBeVisible();
  await expect(
    page.getByText("everything has arrived and the designing has started"),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Back to home" }),
  ).toHaveAttribute("href", "/");
  // The mascot peeks in but never rises past its place nor tilts, and its drawing is cut above the plate: the plate
  // under the cake is never seen, not even mid-way (Bohoka 2026-12-17).
  const peek = await page.locator("[data-body] span[class*=mascot]").evaluate(
    (m) =>
      new Promise<{
        highest: number;
        rest: number;
        tilted: boolean;
        clip: string;
      }>((done) => {
        const step = m.parentElement!;
        const top = () =>
          m.getBoundingClientRect().top - step.getBoundingClientRect().top;
        let highest = Infinity;
        let tilted = false;
        const t0 = performance.now();
        const frame = () => {
          highest = Math.min(highest, top());
          // (a matrix's second number is the turn's sine: 0 untilted)
          const b = getComputedStyle(m).transform.split(",")[1];
          if (b && Math.abs(Number(b)) > 1e-3) tilted = true;
          const spent = performance.now() - t0;
          const moving = m
            .getAnimations()
            .some((a) => a.playState !== "finished");
          if (spent < 5000 && (moving || spent < 500))
            requestAnimationFrame(frame);
          else
            done({
              highest,
              rest: top(),
              tilted,
              clip: getComputedStyle(m).clipPath,
            });
        };
        frame();
      }),
  );
  expect(peek.highest).toBeGreaterThanOrEqual(peek.rest - 0.5);
  expect(peek.tilted).toBe(false);
  expect(peek.clip).toMatch(/inset\(0(px)? 0(px)? 28%/);
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
      .every((a) => a.playState !== "running"),
  );
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze())
      .violations,
  ).toEqual([]);
  // Summary: what was sent, as a page.
  await page.getByRole("button", { name: "Summary" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "We’ve got your idea." }),
  ).toBeFocused();
  await expect(page.locator("p", { hasText: /^Summary$/ })).toBeVisible();
  const meta = await page.getByText(/^Enquiry BBL-/).textContent();
  const ref = /BBL-\d{4}-E-\d+/.exec(meta ?? "")![0];
  await expect(page.locator("dl").first()).toContainText("“Lilac and gold”");
  await expect(
    page.getByRole("heading", { name: "What happens next" }),
  ).toBeVisible();
  const { db, close } = connect();
  let token = "";
  try {
    const [row] = await db
      .select()
      .from(enquiries)
      .where(eq(enquiries.reference, ref));
    token = row.token;
    expect(row).toMatchObject({
      status: "new",
      name: "Mairi Sinclair",
      email: "mairi@example.co.uk",
      // The budget was never moved: sent with gaps.
      withGaps: true,
    });
    expect(row.answers).toMatchObject({
      v: 2,
      occasion: "Just because",
      servings: "12 people",
      handover: "collect",
      sponge: "Vanilla",
      filling: "Salted caramel",
      dietary: ["None"],
      anything: "Lilac and gold",
      budgetPence: null,
    });
    const [six] = await db
      .select()
      .from(mailSends)
      .where(eq(mailSends.key, `enquiry:${ref}:6`));
    expect(six).toMatchObject({
      to: "mairi@example.co.uk",
      template: "enquiry-received",
    });
    expect(JSON.stringify(six.data)).toContain("Salted caramel");
    expect(JSON.stringify(six.data)).not.toMatch(/Lilac|Mairi/);
  } finally {
    await close();
  }
  await page.goto(`/my-enquiry/${token}`);
  const rows = page.locator("dl");
  await expect(rows).toContainText("Sponge");
  await expect(rows).toContainText("Collect from Linda");
  await expect(rows).toContainText("“Lilac and gold”");
});

test("/bespoke: the flow at every width, phones too (the form is retired); /bespoke/new leads to /bespoke", async ({
  page,
}) => {
  await page.goto("/bespoke/new");
  await expect(page).toHaveURL(/\/bespoke$/);
  const flowShown = page.getByRole("button", { name: "Start enquiry" });
  await expect(flowShown).toBeVisible();
  await expect(
    page.getByRole("button", { name: "My date is still flexible" }),
  ).toHaveCount(0);
  for (const size of [
    { width: 1119, height: 900 },
    { width: 834, height: 1117 },
    { width: 768, height: 950 },
    { width: 1024, height: 691 },
    { width: 402, height: 902 },
    { width: 360, height: 740 },
    { width: 932, height: 430 },
  ]) {
    await page.setViewportSize(size);
    await expect(flowShown, `${size.width} × ${size.height}`).toBeVisible();
  }
});

// Bohoka 2026-12-17 (checked on an iPad, 1180 × 760 in Safari): one screen with the indicator in sight, the
// moustache in the “o”, easy sliders without a ring, the note's “!”, one look of ??? everywhere, two lines.
const IPAD = { width: 1180, height: 760 };

/** The step and the indicator on one screen under the header, nothing scrolled. */
async function oneScreen(page: Page, height = IPAD.height) {
  // (nothing pointed at: a grown card or button may reach past its place)
  await page.mouse.move(5, 5);
  await settled(page);
  const r = await page.evaluate(() => {
    const header = document.querySelector("header")!.getBoundingClientRect();
    const nav = document
      .querySelector('nav[aria-label="Enquiry steps"]')!
      .getBoundingClientRect();
    let bottom = 0;
    let lowest = "";
    for (const el of document.querySelectorAll<HTMLElement>(
      "[data-body] *:not(dialog *)",
    )) {
      const b = el.getBoundingClientRect();
      if (
        b.width &&
        b.height &&
        b.right > 0 &&
        getComputedStyle(el).visibility !== "hidden" &&
        b.bottom > bottom
      ) {
        bottom = b.bottom;
        lowest = `${el.tagName}.${el.className} “${el.textContent?.slice(0, 30)}”`;
      }
    }
    return { y: scrollY, header: header.bottom, nav: nav.top, bottom, lowest };
  });
  expect(r.y).toBe(0);
  expect(r.nav).toBeGreaterThanOrEqual(r.header - 1);
  expect(r.bottom, r.lowest).toBeLessThanOrEqual(height + 1);
}

/** Two looks of the marks alike: the same turns, the places within a pixel's rounding (0.03 em). */
function sameLook(a: (string | number)[][], b: (string | number)[][]) {
  expect(a).toHaveLength(b.length);
  a.forEach((m, i) => {
    expect(m[0] as number).toBeCloseTo(b[i][0] as number, 1);
    expect(m[1] as number).toBeCloseTo(b[i][1] as number, 1);
    expect(m[2]).toBe(b[i][2]);
  });
}

/** The first blank's three marks (marks.tsx): each one's place from the first one's, in em of the marks, and its
 *  turn. */
const marksLook = (page: Page) =>
  page
    .locator("[data-body] [class*=_marks]")
    .first()
    .evaluate((m) => {
      const em = parseFloat(getComputedStyle(m).fontSize);
      // (each mark's own box: the figure inside it waves, 13 %)
      const boxes = [...m.children].map((k) => k.getBoundingClientRect());
      return [...m.children].map((k, i) => [
        +((boxes[i].left - boxes[0].left) / em).toFixed(2),
        +((boxes[i].top - boxes[0].top) / em).toFixed(2),
        getComputedStyle(k).transform,
      ]);
    });

test("iPad width: the occasion and when steps fit one screen; the moustache sits in the middle of the “o”", async ({
  page,
}) => {
  await page.setViewportSize(IPAD);
  await toOccasion(page);
  await oneScreen(page);
  const card = cards(page).filter({ hasText: "For adults" });
  const m = await card.locator("svg").evaluate((svg) => {
    const o = svg.parentElement!;
    const b = o.getBoundingClientRect();
    const s = svg.getBoundingClientRect();
    const cs = getComputedStyle(o);
    const em = parseFloat(cs.fontSize);
    return {
      // the letter's middle: half its advance (less the letter spacing after it); 0.359 em over its foot (measured)
      dx:
        s.x +
        s.width / 2 -
        (b.x + (b.width - parseFloat(cs.letterSpacing)) / 2),
      dy: (s.y + s.height / 2 - (b.bottom - 0.359 * em)) / em,
    };
  });
  expect(Math.abs(m.dx)).toBeLessThan(1);
  expect(Math.abs(m.dy)).toBeLessThan(0.02);

  await card.click();
  await expect(
    page.getByRole("heading", { level: 1, name: "For when and for how many?" }),
  ).toBeFocused();
  await oneScreen(page);
});

test("live numbers roll: only the figures that change roll up, the number reads as it is", async ({
  page,
}) => {
  await toWhen(page);
  await sentence(page).click();
  const many = page.getByRole("dialog", { name: "For how many?" });
  const count = many.locator("output");
  await many.getByRole("slider").fill("10");
  await expect(count).toHaveText("10");
  await many.getByRole("slider").fill("12");
  // 10 → 12: the 1 stays, the 0 rolls away and the 2 comes up in its place.
  await expect(count).toHaveText("12");
  await expect(count.locator("[data-c]")).toHaveCount(1);
  await expect(count.locator("[data-c]")).toHaveAttribute("data-c", "0");
  expect(
    await count.evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .map((a) => (a as CSSAnimation).animationName)
        .sort(),
    ),
  ).toEqual(expect.arrayContaining([expect.stringMatching(/roll-in/)]));
  await many.getByRole("slider").fill("100");
  await expect(count).toHaveText("100");
});

test("The people slider: touched anywhere it jumps there and follows; no ring round it, the keys still show focus", async ({
  page,
}) => {
  await toWhen(page);
  await sentence(page).click();
  const many = page.getByRole("dialog", { name: "For how many?" });
  const slider = many.getByRole("slider");
  await settled(page);
  const box = (await slider.boundingBox())!;
  const at = (f: number) => box.x + 29 + (box.width - 58) * f;
  const y = box.y + box.height / 2;
  // Off the pill: three quarters along.
  await page.mouse.click(at(0.75), y);
  await expect(slider).toHaveValue(String(Math.round(150 * 0.75)));
  // Pressed at a fifth and dragged to the middle.
  await page.mouse.move(at(0.2), y);
  await page.mouse.down();
  await expect(slider).toHaveValue("30");
  await page.mouse.move(at(0.5), y, { steps: 5 });
  await page.mouse.up();
  await expect(slider).toHaveValue("75");
  await expect(many.locator("output")).toHaveText("75");
  expect(await slider.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe(
    "none",
  );
  await expect(slider).not.toHaveAttribute("data-keys");
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveValue("76");
  await expect(slider).toHaveAttribute("data-keys", "");
  expect(await slider.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe(
    "none",
  );
});

test("iPad width: the idea fits one screen as drawn; the taste's note “!” grows with it, fades, and goes once written", async ({
  page,
}) => {
  await page.setViewportSize(IPAD);
  await toIdea(page);
  await oneScreen(page);
  const f = await frame(page);
  // Figma 1868:14613, every length × the design pixel: the pictures' heading on two lines, its line under it.
  const refs = page.getByRole("heading", {
    level: 2,
    name: "If you have pictures as references",
  });
  const rb = (await refs.boundingBox())!;
  const lh = await refs.evaluate((el) =>
    parseFloat(getComputedStyle(el).lineHeight),
  );
  expect(Math.round(rb.height / lh)).toBe(2);
  const share = (await page
    .getByText("you can share them here")
    .boundingBox())!;
  expect(share.y).toBeGreaterThanOrEqual(rb.y + rb.height - 1);
  expect(rb.x).toBeGreaterThan(f.x + 640 * f.u);

  await write(page, idea(page), "Lilac and gold");
  await moveOn(page).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "The taste." }),
  ).toBeFocused();
  await oneScreen(page);
  const note = page.locator("[data-body] [data-writable]:has(textarea)");
  // The “!” is part of the note: it grows with it.
  const badge = note.locator("[class*=badge]");
  await expect(badge).toHaveCount(1);
  const opacity = () =>
    badge.evaluate((el) => Number(getComputedStyle(el).opacity));
  expect(await opacity()).toBe(1);
  await note.hover();
  // Once the note has grown it shrinks away (240 ms + 560 ms).
  await expect.poll(opacity, { timeout: 2000 }).toBe(0);
  await page.mouse.move(5, 5);
  await expect.poll(opacity, { timeout: 2000 }).toBe(1);
  // Written in: gone for good, even when the note is left.
  await note.click();
  await expect(note.locator("textarea")).toBeFocused();
  await page.keyboard.type("Gold leaf");
  await page.mouse.move(5, 5);
  await page.waitForTimeout(500);
  await expect(badge).toHaveCount(0);
});

test("One look of ??? on every step (step 2's), the summary too; Where takes two lines, never past the middle", async ({
  page,
}) => {
  test.slow();
  await page.setViewportSize(IPAD);
  await toWhen(page);
  const drawn = await marksLook(page);
  expect(drawn).toHaveLength(3);

  await toWhere(page);
  await oneScreen(page);
  sameLook(await marksLook(page), drawn);
  const f = await frame(page);
  const middle = f.x + 640 * f.u;
  // A long place: two lines left of the middle, the type as drawn there (72); longer still, smaller, still two lines.
  const s = toSentence(page);
  for (const [place, drawnSize] of [
    ["Hopetoun House", true],
    ["Hopetoun House, South Queensferry", false],
    // one long word breaks inside itself, never runs over (Bohoka's iPad, 2026-12-17)
    ["DxzvghzfldjbvnxzjvnxzfbvunvxzfngvxcmbnfzdnbcvxsfDxzvghzfldjbvnxz", false],
  ] as const) {
    await s.click();
    const where = page.getByRole("dialog", { name: "Where to?" });
    await where.getByRole("textbox", { name: "Where to" }).fill(place);
    await where.getByRole("button", { name: "Done" }).click();
    await expect(s).toHaveAttribute("data-two", "");
    await page.mouse.move(5, 5);
    await settled(page);
    const sb = (await s.boundingBox())!;
    expect(sb.x + sb.width).toBeLessThanOrEqual(middle);
    const { size, lines, over } = await s.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        over: el.scrollWidth - el.clientWidth,
        size: parseFloat(cs.fontSize),
        lines: Math.round(
          (el as HTMLElement).offsetHeight / parseFloat(cs.lineHeight),
        ),
      };
    });
    expect(lines).toBe(2);
    expect(over).toBeLessThanOrEqual(1);
    if (drawnSize) expect(size).toBeCloseTo(72 * f.u, 0);
    else expect(size).toBeLessThan(72 * f.u);
    await oneScreen(page);
  }
  // Collecting: “I’ll collect it in Winchburgh.” on two lines too, left of the middle.
  await page
    .getByRole("button", { name: "I’ll collect it from Linda" })
    .click();
  const c = page.locator("[data-body] p[data-two]");
  await expect(c).toContainText("I’ll collect it in");
  const cb = (await c.boundingBox())!;
  expect(cb.x + cb.width).toBeLessThanOrEqual(middle);
  await oneScreen(page);

  // About you and the summary (the budget left open: ???) draw the same three.
  await page
    .getByRole("button", { name: "Let’s get to know each other" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Nice to meet you." }),
  ).toBeFocused();
  await oneScreen(page);
  sameLook(await marksLook(page), drawn);
  await page.getByRole("button", { name: NAME }).click();
  const name = page.getByRole("dialog", { name: "Your name?" });
  await name.getByRole("textbox", { name: "Full name" }).fill("Mairi Sinclair");
  await name.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: REACH }).click();
  const reach = page.getByRole("dialog", { name: "How can I reach you?" });
  await reach
    .getByRole("textbox", { name: "Email" })
    .fill("mairi@example.co.uk");
  await reach.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "summary" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Your cake." }),
  ).toBeFocused();
  await oneScreen(page);
  sameLook(await marksLook(page), drawn);
});

// The upright tablet (Bohoka 2026-12-17, 834 × 1194, Figma 1904:15226 …): its own drawing, the indicator inside the
// top 119 band, every step on one screen at an 11" iPad and the smallest upright tablet.
for (const size of [
  { width: 834, height: 1117 },
  { width: 768, height: 950 },
]) {
  test(`upright tablet ${size.width} × ${size.height}: every step on one screen, the indicator inside its band`, async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await page.setViewportSize(size);
    for (const to of [
      toOccasion,
      toWhen,
      toIdea,
      toTaste,
      toWhere,
      toAbout,
      toSummary,
    ]) {
      await to(page);
      await oneScreen(page, size.height);
      const { u } = await frame(page);
      expect(u).toBeCloseTo(
        Math.min(size.width / 834, (size.height - 77) / 1194),
        2,
      );
      const band = await page.evaluate(() => {
        const header = document
          .querySelector("header")!
          .getBoundingClientRect();
        const nav = document
          .querySelector('nav[aria-label="Enquiry steps"]')!
          .getBoundingClientRect();
        let low = 0;
        for (const el of document.querySelectorAll(
          'nav[aria-label="Enquiry steps"] li *',
        )) {
          const b = el.getBoundingClientRect();
          if (b.height) low = Math.max(low, b.bottom);
        }
        return { top: header.bottom, bottom: nav.bottom, low };
      });
      expect(band.bottom - band.top, to.name).toBeLessThanOrEqual(119 * u + 1);
      expect(band.low, to.name).toBeLessThanOrEqual(band.top + 119 * u + 1);
    }
  });
}

test("the hint stays till both blanks are answered, then goes as it came, backwards", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await toWhen(page);
  // (the hint and its arrow come a second after the step, the drawing takes under one more)
  await page.waitForTimeout(2600);
  await settled(page);
  const step = page.locator("[data-body='2'] > div");
  await expect(step).toHaveAttribute("data-hint", "true");
  // Pressed and the first blank answered: still there (Bohoka 2026-12-26).
  await sentence(page).click();
  const many = page.getByRole("dialog", { name: "For how many?" });
  await expect(many).toBeVisible();
  await many.getByRole("slider").fill("24");
  await many.getByRole("button", { name: "That’s my answer" }).click();
  const when = page.getByRole("dialog", { name: "When?" });
  await expect(when).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(when).toBeHidden();
  await expect(step).toHaveAttribute("data-hint", "true");
  // The last one answered: it goes — the arrow draws back first, then the words go.
  await sentence(page).click();
  await expect(when).toBeVisible();
  await pickDay(page);
  await when.getByRole("button", { name: "Dial that!" }).click();
  await expect(when).toBeHidden();
  await expect(step).not.toHaveAttribute("data-hint");
  const timing = await step.evaluate((el) => {
    const t = (sel: string) => {
      const cs = getComputedStyle(el.querySelector(sel)!);
      return `${cs.transitionDelay} ${cs.transitionDuration}`;
    };
    return { words: t("[class*=hintWords]"), arrow: t("[class*=arrowClip]") };
  });
  // the arrow at once over 0.72 s; the words after it (opacity 0.7 s, scale 0.52 s in)
  expect(timing.arrow).toBe("0s 0.72s");
  expect(timing.words).toBe("0.7s, 0.52s 0.2s, 0.38s");
  expect(errors).toEqual([]);
});

// Bohoka 2026-12-17: „mindig középre igazítva … nagyobbak a képek … töltsük ki az oldalt”.
test("Let's get started fills the screen: the words in its middle, the larger pictures round them, clear of the words and of each other", async ({
  page,
}) => {
  test.setTimeout(120_000);
  for (const size of [
    { width: 1280, height: 800 },
    { width: 1920, height: 1080 },
    { width: 1280, height: 1000 },
    { width: 1024, height: 691 },
    { width: 834, height: 1117 },
    { width: 768, height: 950 },
  ]) {
    await page.setViewportSize(size);
    await page.goto("/bespoke");
    await expect(tiles(page).first()).toHaveAttribute("data-shown", "");
    await settled(page);
    const r = await page.evaluate(() => {
      const sec = document
        .querySelector("section[aria-labelledby=bx-intro-title]")!
        .getBoundingClientRect();
      const header = document.querySelector("header")!.getBoundingClientRect();
      const words = ["h1", "p", "button"].map((s) =>
        document
          .querySelector(`section[aria-labelledby=bx-intro-title] ${s}`)!
          .getBoundingClientRect(),
      );
      type P = [number, number][];
      // each picture as its turned square
      const squares: P[] = [
        ...document.querySelectorAll<HTMLElement>("[data-intro-tile]"),
      ].map((t) => {
        const b = t.getBoundingClientRect();
        const [cx, cy] = [(b.left + b.right) / 2, (b.top + b.bottom) / 2];
        const a = (parseFloat(getComputedStyle(t).rotate) * Math.PI) / 180;
        const h = t.offsetWidth / 2;
        return (
          [
            [-h, -h],
            [h, -h],
            [h, h],
            [-h, h],
          ] as P
        ).map(([x, y]) => [
          cx + x * Math.cos(a) - y * Math.sin(a),
          cy + x * Math.sin(a) + y * Math.cos(a),
        ]);
      });
      const box = (b: DOMRect): P => [
        [b.left, b.top],
        [b.right, b.top],
        [b.right, b.bottom],
        [b.left, b.bottom],
      ];
      // apart: some side of one of them has the other wholly beyond it
      const apart = (p: P, q: P) =>
        [p, q].some((s) =>
          s.some(([x1, y1], i) => {
            const [x2, y2] = s[(i + 1) % 4];
            const along = (pts: P) =>
              pts.map(([x, y]) => x * (y2 - y1) - y * (x2 - x1));
            const a = along(p);
            const b = along(q);
            return (
              Math.max(...a) < Math.min(...b) || Math.max(...b) < Math.min(...a)
            );
          }),
        );
      const clash: string[] = [];
      squares.forEach((s, i) => {
        words.forEach((w, k) => {
          if (!apart(s, box(w))) clash.push(`picture ${i} on words ${k}`);
        });
        squares.forEach((o, j) => {
          if (j > i && !apart(s, o)) clash.push(`pictures ${i} and ${j}`);
        });
        const ys = s.map((p) => p[1]);
        if (Math.min(...ys) < sec.top || Math.max(...ys) > sec.bottom)
          clash.push(`picture ${i} past the screen`);
      });
      return {
        top: sec.top - header.bottom,
        bottom: sec.bottom - innerHeight,
        // the words' middle against the screen's middle under the header
        middle:
          (words[0].top + words[2].bottom) / 2 - (sec.top + sec.bottom) / 2,
        across: (words[0].left + words[0].right) / 2 - innerWidth / 2,
        clash,
      };
    });
    const at = `${size.width} × ${size.height}`;
    expect(Math.abs(r.top), at).toBeLessThan(1);
    expect(Math.abs(r.bottom), at).toBeLessThan(1);
    expect(Math.abs(r.middle), at).toBeLessThan(2);
    expect(Math.abs(r.across), at).toBeLessThan(2);
    expect(r.clash, at).toEqual([]);
  }
});

// Bohoka 2026-12-25: the router keeps /bespoke in the document, hidden, once left; the footer still belongs to
// every other page.
test("leaving the flow by a link, the next page has its footer again (and back on /bespoke none)", async ({
  page,
}) => {
  await page.goto("/bespoke");
  const footerShown = () =>
    page.evaluate(() =>
      [...document.querySelectorAll("[data-site-footer]")].some(
        (f) =>
          getComputedStyle(f).display !== "none" &&
          f.getClientRects().length > 0,
      ),
    );
  await expect.poll(footerShown).toBe(false);
  // (the flow running in the browser)
  await expect(page.locator("html[data-flow]")).toHaveCount(1);
  await page.locator("[data-site-header] a[href='/']:visible").first().click();
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(footerShown).toBe(true);
  await page.goBack();
  await expect(page).toHaveURL(/\/bespoke$/);
  await expect.poll(footerShown).toBe(false);
});

// Bohoka 2026-12-17: no footer, a little white to scroll, “Back one step” top left, a refresh keeps everything.
test("the flow has no footer, a few pixels to scroll; Back one step goes back a step, from the first to Let's get started", async ({
  page,
}) => {
  await toIdea(page);
  const look = await page.evaluate(() => ({
    footer: [...document.querySelectorAll("[data-site-footer]")].some(
      (f) => getComputedStyle(f).display !== "none",
    ),
    extra: document.scrollingElement!.scrollHeight - window.innerHeight,
  }));
  expect(look.footer).toBe(false);
  expect(look.extra).toBeGreaterThanOrEqual(20);
  expect(look.extra).toBeLessThanOrEqual(48);
  const back = page.getByRole("button", { name: "Back one step" });
  // top left, under the indicator, clear of the title
  const b = (await back.boundingBox())!;
  const nav = (await page
    .getByRole("navigation", { name: "Enquiry steps" })
    .boundingBox())!;
  const title = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
  expect(b.x).toBeLessThan(120);
  expect(b.y).toBeGreaterThanOrEqual(nav.y + nav.height);
  expect(b.y + b.height).toBeLessThanOrEqual(title.y + 4);
  await back.click();
  await expect(
    page.getByRole("heading", { level: 1, name: "For when and for how many?" }),
  ).toBeFocused();
  await back.click();
  await expect(
    page.getByRole("heading", { level: 1, name: "The occasion." }),
  ).toBeFocused();
  // the answers stay in the indicator, ticked
  await expect(
    page.getByRole("navigation", { name: "Enquiry steps" }),
  ).toContainText("12 people");
  await back.click();
  await expect(
    page.getByRole("button", { name: "Start enquiry" }),
  ).toBeVisible();
  await expect(back).toHaveCount(0);
});

test("a refresh lands on the same step with everything typed, finished or not; nothing is ringed when focused", async ({
  page,
}) => {
  await toIdea(page);
  await idea(page).fill("Three tiers, half written");
  await expect
    .poll(() =>
      page.evaluate(() => sessionStorage.getItem("bbl:bespoke-enquiry")),
    )
    .toContain("half written");
  // no ring round the box or anything in it (Bohoka: never a violet frame)
  const rings = await page.evaluate(() =>
    [document.activeElement!, document.activeElement!.parentElement!].map(
      (e) => getComputedStyle(e).outlineStyle,
    ),
  );
  expect(rings).toEqual(["none", "none"]);
  await page.reload();
  await expect(idea(page)).toHaveValue("Three tiers, half written");
  await expect(
    page.getByRole("navigation", { name: "Enquiry steps" }),
  ).toContainText("12 people");
  await moveOn(page).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "The taste." }),
  ).toBeFocused();
  await line(page, SPONGE).click();
  await page.getByRole("button", { name: "Vanilla", exact: true }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(line(page, SPONGE)).toContainText("vanilla");
  // (the answer is kept once it has been written in)
  await expect
    .poll(() =>
      page.evaluate(() => sessionStorage.getItem("bbl:bespoke-enquiry")),
    )
    .toContain('"sponge":"Vanilla"');
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page
    .getByRole("textbox", { name: "Notes for Linda" })
    .fill("Gold leaf");
  await expect
    .poll(() =>
      page.evaluate(() => sessionStorage.getItem("bbl:bespoke-enquiry")),
    )
    .toContain('"notes":"Gold leaf"');
  await page.reload();
  await expect(
    page.getByRole("heading", { level: 1, name: "The taste." }),
  ).toBeVisible();
  await expect(line(page, SPONGE)).toContainText("vanilla");
  await expect(
    page.getByRole("textbox", { name: "Notes for Linda" }),
  ).toHaveValue("Gold leaf");
  await page.getByRole("button", { name: "Back one step" }).click();
  await expect(idea(page)).toHaveValue("Three tiers, half written");
});

// The upright tablet: every step's title the same small gap under the indicator's band; Where's cards hold their
// lines, the long budget line too (Bohoka 2026-12-17).
test("upright tablet: each step starts just under the indicator; Where's cards hold every line", async ({
  page,
}) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 768, height: 950 });
  const gaps: number[] = [];
  const gap = () =>
    page.evaluate(() => {
      const nav = document
        .querySelector('nav[aria-label="Enquiry steps"]')!
        .getBoundingClientRect();
      const h1 = document.querySelector("[data-body] h1")!;
      const r = document.createRange();
      r.selectNodeContents(h1);
      return r.getClientRects()[0].top - nav.bottom;
    });
  await toWhere(page);
  gaps.push(await gap());
  await page.getByRole("button", { name: "Bring it to me" }).click();
  await toSentence(page).click();
  await page
    .getByRole("textbox", { name: "Where to" })
    .fill("Hopetoun House, South Queensferry");
  await page.getByRole("button", { name: "Done" }).click();
  await budget(page).fill("5000");
  await expect(page.locator("#bx-budget-line")).toContainText("cosy");
  const inside = await page.evaluate(() => {
    const cards = [
      ...document.querySelectorAll<HTMLElement>("[data-body] [class*=card]"),
    ].map((c) => c.getBoundingClientRect());
    const out: string[] = [];
    for (const sel of [
      "[data-body] [class*=area]",
      "#bx-budget-line",
      "[data-body] [class*=ends]",
    ]) {
      const t = document.querySelector(sel)!;
      const r = document.createRange();
      r.selectNodeContents(t);
      for (const b of r.getClientRects())
        if (
          !cards.some(
            (c) =>
              b.left >= c.left &&
              b.right <= c.right &&
              b.top >= c.top &&
              b.bottom <= c.bottom,
          )
        )
          out.push(`${sel}: ${t.textContent}`);
    }
    return out;
  });
  expect(inside).toEqual([]);
  await page.getByRole("button", { name: "Back one step" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "The taste." }),
  ).toBeFocused();
  for (const name of [
    "The taste.",
    IDEA,
    "For when and for how many?",
    "The occasion.",
  ]) {
    await expect(page.getByRole("heading", { level: 1, name })).toBeFocused();
    await page.waitForFunction(() =>
      document.getAnimations().every((a) => a.playState !== "running"),
    );
    gaps.push(await gap());
    await page.getByRole("button", { name: "Back one step" }).click();
  }
  const { u } = await frame(page).catch(() => ({ u: 0.73 }));
  // the line box's top: the same for every step within a few design pixels, near the band
  for (const g of gaps) expect(g).toBeLessThan(80 * 0.732);
  expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(40 * u);
});

// Bohoka 2026-12-17: the chosen occasion holds a moment (its joke on the title, the card a little larger), and the
// step's button changes size as a jelly.
test("choosing an occasion holds about 1.2 s: the title wears its joke, the card grows, then the step moves on", async ({
  page,
}) => {
  await toOccasion(page);
  const card = cards(page).filter({ hasText: "Wedding" });
  await card.click();
  const steps = page.getByRole("navigation", { name: "Enquiry steps" });
  await page.waitForTimeout(800);
  // still here: the joke on, the card grown, nothing written in the indicator yet
  await expect(page.locator('[data-hover="wedding"]')).toHaveCount(1);
  expect(
    await card.evaluate((el) => Number(getComputedStyle(el).scale)),
  ).toBeGreaterThan(1.03);
  await expect(steps.locator('li[data-state="done"]')).toHaveCount(0);
  await expect(
    page.getByRole("heading", { level: 1, name: "For when and for how many?" }),
  ).toBeFocused({ timeout: 4000 });
  await expect(steps.locator('li[data-state="done"]')).toContainText("Wedding");
});

test("the step’s button changes size as a jelly, squashed a little on the way", async ({
  page,
}) => {
  await toIdea(page);
  await idea(page).fill("Three tiers");
  const pill = moveOn(page).locator("span").first();
  const seen = pill.evaluate(
    (el) =>
      new Promise<{ minY: number; maxX: number }>((done) => {
        let minY = 1;
        let maxX = 1;
        const t0 = performance.now();
        const look = () => {
          const m = new DOMMatrix(getComputedStyle(el).transform);
          minY = Math.min(minY, m.d);
          maxX = Math.max(maxX, m.a);
          if (performance.now() - t0 < 2400) requestAnimationFrame(look);
          else done({ minY, maxX });
        };
        requestAnimationFrame(look);
      }),
  );
  await idea(page).press("Enter");
  const { minY, maxX } = await seen;
  // squashed as it widened, stretched as it drew in (and never past 1 s each)
  expect(minY).toBeLessThan(0.97);
  expect(maxX).toBeLessThan(1.2);
  await expect(moveOn(page)).toHaveAttribute("data-face", "go");
});

test("a text box, pressed, glides to the middle larger, the page fading; written in at once; Escape or a tap beside it puts it back", async ({
  page,
}) => {
  await toIdea(page);
  const card = idea(page).locator("xpath=..");
  // (the step's own entrance over first)
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
      .every((a) => a.playState !== "running"),
  );
  const r0 = (await card.boundingBox())!;
  await page.mouse.click(r0.x + r0.width / 2, r0.y + r0.height / 2);
  await expect(page.locator("html[data-lifted]")).toHaveCount(1);
  // written in at once, with the press (Bohoka 2026-12-25: no second tap)
  await expect(idea(page)).toBeFocused({ timeout: 150 });
  // (the pointer off it, so its hover growth, ANIM-05, is not counted)
  await page.mouse.move(5, 5);
  const r1 = await settledBox(card);
  const vw = page.viewportSize()!.width;
  expect(r1.width / r0.width).toBeGreaterThan(1.0);
  expect(r1.width / r0.width).toBeLessThanOrEqual(1.401);
  // the whole box shows, under the header
  const vh = page.viewportSize()!.height;
  expect(r1.y).toBeGreaterThanOrEqual(0);
  expect(r1.y + r1.height).toBeLessThanOrEqual(vh);
  expect(Math.abs(r1.x + r1.width / 2 - vw / 2)).toBeLessThan(4);
  await expect
    .poll(() =>
      page
        .locator("[data-site-header]")
        .evaluate((el) => Number(getComputedStyle(el).opacity)),
    )
    .toBeLessThan(0.3);
  await page.keyboard.type("Gold leaf");
  await expect(idea(page)).toHaveValue("Gold leaf");
  // Escape: back in its place, the words kept and given (the button turns)
  await page.keyboard.press("Escape");
  await expect(page.locator("html[data-lifted]")).toHaveCount(0);
  await expect
    .poll(async () => Math.round((await card.boundingBox())!.y))
    .toBe(Math.round(r0.y));
  await expect(idea(page)).toHaveValue("Gold leaf");
  await expect(stepButton(page)).toHaveAttribute("data-face", /load|tick|go/);
  // a tap beside it puts it back too; the page behind does nothing with that tap
  await page.mouse.click(r0.x + r0.width / 2, r0.y + r0.height / 2);
  await expect(idea(page)).toBeFocused({ timeout: 1500 });
  const go = (await stepButton(page).boundingBox())!;
  await page.mouse.click(go.x + go.width / 2, go.y + go.height / 2);
  await expect(page.locator("html[data-lifted]")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { level: 1, name: IDEA }),
  ).toBeVisible();
  await expect(idea(page)).not.toBeFocused();
});

test("the taste's note lifts the same way, its “!” with it; with reduced motion the box is simply there and written in at once", async ({
  page,
}) => {
  await toTaste(page);
  const notes = page.getByRole("textbox", { name: "Notes for Linda" });
  const note = notes.locator("xpath=..");
  const r0 = (await note.boundingBox())!;
  const badge = note.locator("[class*=badge]");
  const b0 = (await badge.boundingBox())!;
  await note.click();
  await expect(notes).toBeFocused({ timeout: 1500 });
  const r1 = await settledBox(note);
  const b1 = (await badge.boundingBox())!;
  // the “!” keeps its corner of the note
  expect(
    Math.abs(b1.x - r1.x - (b0.x - r0.x) * (r1.width / r0.width)),
  ).toBeLessThan(3);
  await page.keyboard.press("Escape");
  await expect(page.locator("html[data-lifted]")).toHaveCount(0);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await note.click();
  // at once: no flight, the focus straight away
  await expect(notes).toBeFocused({ timeout: 150 });
  expect(await note.evaluate((el) => el.getAnimations().length)).toBe(0);
  await page.keyboard.type("Gold");
  await notes.blur();
  await expect(page.locator("html[data-lifted]")).toHaveCount(0);
  await expect(notes).toHaveValue("Gold");
});

// The phone (Bohoka 2026-12-17: Figma 1911:14767 … 1912:15103, 402 wide, with the tablet's rules): the compact
// indicator, one column, every popup the site's own phone sheet, the summary as a list.
const PHONE = { width: 402, height: 874 };

/** Nothing reaches past the phone's sides. */
const noSideways = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);

test("phone: the compact indicator names the step and lists the answers; each step one column, nothing past the sides", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await toWhen(page);
  const nav = page.getByRole("navigation", { name: "Enquiry steps" });
  await expect(nav).toContainText("Step 2 of 7");
  await expect(nav).toContainText("When & how many");
  await expect(nav).toContainText("Just because ✦");
  await expect(page.getByText("tap it to fill it in!")).toBeVisible();
  await noSideways(page);
  await settled(page);
  expect(
    await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze(),
  ).toHaveProperty("violations", []);
});

test("phone: scrolled down, the page first glides to its top, then the step changes there", async ({
  page,
}) => {
  await page.setViewportSize({ width: 402, height: 520 });
  await toOccasion(page);
  // Watch: while step 1 is still on screen the page reaches its top; step 2 arrives at the top.
  await page.evaluate(() => {
    const w = window as unknown as {
      seen: { y: number; body: string | null }[];
    };
    w.seen = [];
    const look = () => {
      w.seen.push({
        y: scrollY,
        body:
          document.querySelector("[data-body]")?.getAttribute("data-body") ??
          null,
      });
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await cards(page).filter({ hasText: "Something" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "For when and for how many?" }),
  ).toBeVisible();
  const seen = await page.evaluate(
    () =>
      (window as unknown as { seen: { y: number; body: string | null }[] })
        .seen,
  );
  const first = seen.findIndex((s) => s.body === "1" && s.y > 2);
  expect(first).toBeGreaterThanOrEqual(0);
  const top = seen.findIndex((s, i) => i > first && s.body === "1" && s.y < 1);
  expect(top).toBeGreaterThan(first);
  // it glided (several frames on the way), and step 2 came only at the top
  expect(seen.slice(first, top).filter((s) => s.y > 2).length).toBeGreaterThan(
    4,
  );
  expect(seen.filter((s) => s.body === "2").every((s) => s.y < 1)).toBe(true);
});

test("phone: the popups are the site's phone sheet — at the bottom, a little in from the edges, the grey line to pull down", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await toWhen(page);
  await sentence(page).click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toHaveAttribute("data-kind", "sheet");
  await expect(dialog.locator("[data-grab]")).toHaveCount(1);
  await settled(page);
  const panel = (await dialog
    .getByRole("slider")
    .locator("xpath=ancestor::div[contains(@class,'panel')][1]")
    .boundingBox())!;
  expect(panel.x).toBeGreaterThanOrEqual(11);
  expect(panel.x + panel.width).toBeLessThanOrEqual(PHONE.width - 11);
  expect(panel.y + panel.height).toBeGreaterThan(PHONE.height - 40);
  expect(panel.y + panel.height).toBeLessThanOrEqual(PHONE.height);
  // Nothing lies over the slider (the button's 44 px hit area once covered the sheet): a touch reaches it.
  const track = (await dialog.getByRole("slider").boundingBox())!;
  expect(
    await page.evaluate(
      ([x, y]) => document.elementFromPoint(x, y)?.tagName,
      [track.x + track.width * 0.7, track.y + track.height / 2],
    ),
  ).toBe("INPUT");
  // The calendar's seven days fit the sheet, each at least 44 wide.
  await dialog.getByRole("slider").fill("80");
  await page.getByRole("button", { name: "That’s my answer" }).click();
  const day = page
    .locator("dialog[open] [data-shown] label[data-state]")
    .first();
  await expect(day).toBeVisible();
  expect((await day.boundingBox())!.width).toBeGreaterThanOrEqual(43.5);
  await noSideways(page);
});

test("phone: Your cake reads as a list of labelled answers; tapping one goes to its step", async ({
  page,
}) => {
  test.slow();
  await page.setViewportSize(PHONE);
  await toSummary(page);
  const rows = page.locator("[data-body] ul [data-answer]");
  await expect(rows).toHaveCount(8);
  await expect(page.locator("[data-answer=you]")).toContainText(
    "Mairi Sinclair · mairi@example.co.uk",
  );
  await noSideways(page);
  await page.locator("[data-answer=occasion]").click();
  await expect(
    page.getByRole("heading", { level: 1, name: "The occasion." }),
  ).toBeFocused();
});
