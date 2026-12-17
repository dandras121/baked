import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { connect } from "../src/db/client";
import { enquiries, mailSends } from "../src/db/schema";

// The new bespoke enquiry, desktop first (Bohoka 2026-12-16): /bespoke from 1120 px since slice B8b (answer 3A).
// B1: “Let's get started” (the pictures pop in round the page once it has opened) and the first step sliding in
// from the right with the step indicator.
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "desktop first");
});

const tiles = (page: Page) => page.locator("[data-intro-tile]");
const IDEA = "The cake as you imagined it.";

test("Let's get started: words and button, then the pictures pop in round the page", async ({
  page,
}) => {
  await page.goto("/bespoke");
  await expect(
    page.getByRole("heading", { level: 1, name: "Let’s get started !" }),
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
        .locator("[class*=base] svg")
        .evaluate((el) => getComputedStyle(el).opacity),
    )
    .toBe("1");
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
      "you can tell an aproximate data if you’re not sure in something",
    ),
  ).toBeVisible();
  await expect(sentence(page)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "let’s talk about your idea" }),
  ).toBeVisible();

  // The six question marks wave in reading order: the same 5 % grow, each a little later than the one before.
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
  const go = page.getByRole("button", { name: "let’s talk about your idea" });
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
const moveOn = (page: Page) =>
  page.getByRole("button", { name: "move to the next step" });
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
  // Positions on the 1280 frame (body y = frame y − 54 + the indicator).
  const box = (await page
    .locator("[data-body] [data-writable]:has(textarea)")
    .boundingBox())!;
  expect(Math.round(box.x)).toBe(69);
  expect(Math.round(box.width)).toBe(434);
  expect(Math.round(box.height)).toBe(246);
  const cards = await add.evaluateAll((els) =>
    els.map((e) => {
      const li = e.closest("li")!;
      return { rotate: getComputedStyle(li).rotate, w: li.offsetWidth };
    }),
  );
  expect(cards).toEqual([
    { rotate: "10deg", w: 129 },
    { rotate: "none", w: 129 },
    { rotate: "-10deg", w: 129 },
  ]);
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
  await idea(page).fill(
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
  await idea(page).fill("Chocolate");
  await moveOn(page).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Taste" }),
  ).toBeFocused();
});

// B5: “The taste.” (1890:14538): three sentences to fill, each with its popup, and a note for Linda.
async function toTaste(page: Page) {
  await toIdea(page);
  await idea(page).fill("Lilac and gold");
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
  const go = page.getByRole("button", { name: "Continue" });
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

  await page
    .getByRole("textbox", { name: "Notes for Linda" })
    .fill("No alcohol please");
  await go.click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Where & how much?" }),
  ).toBeFocused();
  await expect(steps(page)).toContainText(/Step 4, done:\s*Vanilla · Not sure/);
});

test("The taste: a long answer sets its sentence smaller, clear of the note", async ({
  page,
}) => {
  await toTaste(page);
  await line(page, FILLING).click();
  const filling = page.getByRole("dialog", { name: "Which filling?" });
  await filling.getByRole("button", { name: "Raspberry & cream" }).click();
  await filling.getByRole("button", { name: "Done" }).click();
  await expect(page.locator("[data-answer=filling]")).toHaveText(
    "raspberry & cream",
  );
  // (away from the sentence: pointing at it grows it, ANIM-07)
  await page.mouse.move(5, 5);
  await page.waitForTimeout(600);
  const note = (await page
    .locator("[data-body] [data-writable]:has(textarea)")
    .boundingBox())!;
  const box = (await line(page, FILLING).boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(671);
  expect(box.x).toBeGreaterThan(note.x + note.width);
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

  // Going on without a place asks for it (4A).
  await page
    .getByRole("button", { name: "Let’s get to know eachother" })
    .click();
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
    .getByRole("button", { name: "Let’s get to know eachother" })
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
    .getByRole("button", { name: "Let’s get to know eachother" })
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
    .getByRole("button", { name: "Let’s get to know eachother" })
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

  const summary = page.getByRole("button", { name: "summary" });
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
  await page.getByRole("button", { name: "summary" }).click();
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
    .getByRole("button", { name: "Let’s get to know eachother" })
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
  await idea(page).fill("Lilac and gold, three tiers");
  await moveOn(page).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Your cake." }),
  ).toBeFocused();
  await expect(steps(page)).toContainText("Lilac and gold, three…");
});

test("Send it to Linda: saved with its answers, e-mail 6 queued without the words typed, Your enquiry reads them all", async ({
  page,
}) => {
  test.slow();
  await toSummary(page);
  await page.getByRole("button", { name: "Send it to Linda" }).click();
  await expect(page).toHaveURL(/\/bespoke\/sent\?ref=/, { timeout: 15_000 });
  const ref = new URL(page.url()).searchParams.get("ref")!;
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

test("/bespoke: the flow from 1120 px, the form below it; /bespoke/new leads to /bespoke", async ({
  page,
}) => {
  await page.goto("/bespoke/new");
  await expect(page).toHaveURL(/\/bespoke$/);
  await expect(
    page.getByRole("button", { name: "Start enquiry" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "My date is still flexible" }),
  ).toBeHidden();
  await page.setViewportSize({ width: 1119, height: 900 });
  await expect(
    page.getByRole("button", { name: "My date is still flexible" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Start enquiry" }),
  ).toBeHidden();
});
