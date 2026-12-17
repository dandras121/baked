import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { connect } from "../src/db/client";
import { enquiries, galleryPhotos } from "../src/db/schema";
import { addDays, londonDate } from "../src/lib/london-time";

// Slice 7.1a: the bespoke enquiry form (§7.1) — without pictures (7.1b).
const octet = () => Math.floor(Math.random() * 254) + 1;
// From 768 px (and 600 high) /bespoke shows the new flow (Bohoka 2026-12-17: answer 3A, then the tablet drawing):
// the form is a phone's, upright or on its side.
test.beforeEach(({}, testInfo) => {
  test.skip(
    testInfo.project.name !== "phone",
    "tablets and desktops show the new flow",
  );
});

test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({
    "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}`,
  });
});

const axe = async (page: Page) =>
  (
    await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze()
  ).violations;
/** The form reacts once the page has started (a pill toggles); typing before that would not reach it. */
async function ready(page: Page) {
  const p = page.getByRole("button", { name: "My date is still flexible" });
  await p.click();
  await expect(p).toHaveAttribute("aria-pressed", "true");
  await p.click();
  await expect(p).toHaveAttribute("aria-pressed", "false");
}
const pill = (page: Page, group: RegExp | string, name: string) =>
  page
    .getByRole("group", { name: group })
    .getByRole("button", { name, exact: true });

async function fillAll(page: Page) {
  await ready(page);
  await pill(page, /The occasion/, "Birthday").click();
  await page
    .getByLabel("Date of the event")
    .fill(addDays(londonDate(new Date()), 60));
  await pill(page, /How many servings/, "20 – 40").click();
  await pill(page, /Where it needs to go/, "Edinburgh").click();
  await pill(page, /Budget/, "£250 – 400").click();
  await pill(page, "Finish", "Buttercream").click();
  await pill(page, "Flavour", "Vanilla").click();
  await page.getByLabel("Full name").fill("Mairi Sinclair");
  await page
    .locator("#bespoke-email")
    .fill(`bespoke-${Date.now()}@example.com`);
}

test("redesign (Bohoka 2026-12-11): the title on the left, the questions as open rows (no cards) with clear unnumbered titles — beside their answers from the tablet up — and the Anything else hint in the field", async ({
  page,
}, testInfo) => {
  await page.goto("/bespoke");
  const titles = [
    "The occasion",
    "The date",
    "How many servings",
    "Where it needs to go",
    "Budget",
    "Finish and flavour",
    "Dietary needs",
    "Anything else",
    "Add up to three pictures",
    "Your details",
  ];
  for (const t of titles)
    await expect(
      page.getByRole("heading", { level: 2, name: t, exact: true }),
    ).toBeVisible();
  // No numbering left anywhere on the form.
  expect(await page.locator("form").innerText()).not.toMatch(/\b0\d ·/);
  // The hint is the field's faint placeholder, not a line beside it.
  const area = page.locator("#bespoke-anything");
  await expect(area).toHaveAttribute(
    "placeholder",
    "In your own words — as much or as little as you like",
  );
  expect(
    await area.evaluate((el) => getComputedStyle(el, "::placeholder").color),
  ).toBe("rgb(117, 108, 130)");
  // “Dreams come true.” starts at the left, not centred.
  const vw = page.viewportSize()!.width;
  const title = (await page
    .getByRole("heading", { level: 1 })
    .evaluate((el) => {
      const r = document.createRange();
      r.selectNodeContents(el);
      const b = r.getBoundingClientRect();
      return { left: b.left, right: b.right };
    }))!;
  expect(title.left).toBeLessThan(vw - title.right - 40);
  // No card: a row has no fill, shadow or corners, only a hairline above it, and spans the page.
  const row = page
    .getByRole("heading", { level: 2, name: "The occasion", exact: true })
    .locator("xpath=ancestor::section[1]");
  const look = await row.evaluate((el) => {
    const cs = getComputedStyle(el);
    return {
      shadow: cs.boxShadow,
      radius: cs.borderTopLeftRadius,
      line: cs.borderTopWidth,
    };
  });
  expect(look).toEqual({ shadow: "none", radius: "0px", line: "1px" });
  const box = (await row.boundingBox())!;
  expect(box.width).toBeGreaterThan(vw * 0.85);
  // The title beside its answers from the tablet up, above them on the phone.
  const heading = (await row.getByRole("heading").boundingBox())!;
  const pills = (await row.getByRole("group").boundingBox())!;
  if (testInfo.project.name === "phone")
    expect(pills.y).toBeGreaterThan(heading.y + heading.height);
  else {
    expect(pills.x).toBeGreaterThan(heading.x + heading.width);
    expect(Math.abs(pills.y - heading.y)).toBeLessThan(16);
  }
});

test("no field or pill runs off its row or the page, at every width in between (Bohoka 2026-12-11)", async ({
  page,
}) => {
  // The form is a phone's: upright, then on its side (too short for the flow, however wide).
  const sizes = [
    ...[320, 360, 375, 402, 430].map((width) => ({ width, height: 900 })),
    ...[667, 844, 932].map((width) => ({ width, height: 430 })),
  ];
  await page.goto("/bespoke");
  for (const { width, height } of sizes) {
    await page.setViewportSize({ width, height });
    const off = await page.evaluate(() => {
      const out: string[] = [];
      const vw = document.documentElement.clientWidth;
      for (const sec of document.querySelectorAll("form section")) {
        const s = sec.getBoundingClientRect();
        for (const el of sec.querySelectorAll<HTMLElement>(
          "input:not([type=checkbox]), textarea, button, [data-writable]",
        )) {
          const r = el.getBoundingClientRect();
          if (r.width && (r.right > s.right + 1 || r.left < s.left - 1))
            out.push(`${el.id || el.textContent} ${r.left}-${r.right}`);
        }
      }
      if (document.documentElement.scrollWidth > vw) out.push("page scrolls");
      return out;
    });
    expect(off, `at ${width} px`).toEqual([]);
  }
});

test("the page: intro from Settings, How this works, axe", async ({ page }) => {
  await page.goto("/bespoke");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    /Dreams\s*come true\./,
  );
  await expect(
    page.getByText("Bespoke cakes start at £160.", { exact: false }),
  ).toBeVisible();
  await expect(page.getByText("three to four weeks")).toBeVisible();
  // A guide, not a deadline (Bohoka 2026-11-09).
  await expect(
    page.getByRole("heading", { name: "Ideally, ask this far ahead" }),
  ).toBeVisible();
  await expect(
    page.getByText("Later is often fine too — send it anyway", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Free delivery covers Edinburgh & the Lothians.", {
      exact: false,
    }),
  ).toBeVisible();
  expect(await axe(page)).toEqual([]);
});

test("pills: tapping the selected one clears it; None and the other dietary pills; the consent box", async ({
  page,
}) => {
  await page.goto("/bespoke");
  const wedding = pill(page, /The occasion/, "Wedding");
  await wedding.click();
  await expect(wedding).toHaveAttribute("aria-pressed", "true");
  await wedding.click();
  await expect(wedding).toHaveAttribute("aria-pressed", "false");
  await pill(page, /Dietary needs/, "No nuts").click();
  await expect(
    page.getByText("I agree to Linda using this to make my cake safely."),
  ).toBeVisible();
  await pill(page, /Dietary needs/, "None").click();
  await expect(pill(page, /Dietary needs/, "No nuts")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(
    page.getByText("I agree to Linda using this to make my cake safely."),
  ).toHaveCount(0);
});

test("dates: the calm warnings, never a block", async ({ page }) => {
  await page.goto("/bespoke");
  await ready(page);
  const today = londonDate(new Date());
  await page.getByLabel("Date of the event").fill(addDays(today, 9));
  await expect(
    page.getByText(/^That is nine days away — very soon for a bespoke cake\./),
  ).toBeVisible();
  await pill(page, /The occasion/, "Wedding").click();
  await expect(page.getByText(/very soon for a wedding cake/)).toBeVisible();
  await page.getByLabel("Date of the event").fill(addDays(today, 100));
  await expect(
    page.getByText(
      /months? away — weddings are usually booked about six months ahead\./,
    ),
  ).toBeVisible();
  await expect(page.getByText("You can still send it")).toBeVisible();
});

test("missing answers: the summary, Take me to the first one, send it anyway with a phone", async ({
  page,
}) => {
  await page.goto("/bespoke");
  await page.getByLabel("Full name").fill("Mairi Sinclair");
  await page.getByRole("button", { name: "Send my enquiry" }).click();
  await expect(
    page.getByText("Add an email address or a phone number so I can reply."),
  ).toBeVisible();
  await page.locator("#bespoke-phone").fill("07700 900 000");
  await pill(page, /The occasion/, "Birthday").click();
  await page.getByRole("button", { name: "Send my enquiry" }).click();
  await expect(page.getByText("Seven things still need you")).toBeVisible();
  await expect(page.getByText("· How many servings.")).toBeVisible();
  await expect(page.getByText("· Your email address.")).toBeVisible();
  await page.getByRole("button", { name: "Take me to the first one" }).click();
  await page
    .getByRole("button", { name: "or send it anyway and I will call you" })
    .click();
  await expect(page).toHaveURL(/\/bespoke\/sent\?ref=BBL-\d{4}-E-\d{4}/);
  await expect(
    page.getByText(
      /^Enquiry BBL-\d{4}-E-\d{4} · nothing has been charged and nothing is committed$/,
    ),
  ).toBeVisible();
});

test("a full enquiry is sent and stored; the dietary consent is needed", async ({
  page,
}) => {
  await page.goto("/bespoke");
  await fillAll(page);
  await pill(page, /Dietary needs/, "Vegan").click();
  await page.getByRole("button", { name: "Send my enquiry" }).click();
  await expect(
    page.getByText("Please tick this so I can use your dietary answers."),
  ).toBeVisible();
  await page
    .getByText("I agree to Linda using this to make my cake safely.")
    .click();
  await page.getByRole("button", { name: "Send my enquiry" }).click();
  await expect(page).toHaveURL(/\/bespoke\/sent\?ref=/);
  const ref = new URL(page.url()).searchParams.get("ref")!;
  const { db, close } = connect();
  try {
    const [row] = await db
      .select()
      .from(enquiries)
      .where(eq(enquiries.reference, ref));
    expect(row).toMatchObject({ status: "new", withGaps: false });
    expect(row.answers).toMatchObject({
      dietary: ["Vegan"],
      dietaryConsent: true,
      flavour: "Vanilla",
    });
  } finally {
    await close();
  }
  // Opened directly, the sent page goes back to the form.
  await page.goto("/bespoke/sent?ref=BBL-2026-E-0001&t=forged");
  await expect(page).toHaveURL(/\/bespoke$/);
});

test("Inspired by: from the gallery, removable", async ({ page }) => {
  process.loadEnvFile?.(".env.local");
  const { db, close } = connect();
  let id = 0;
  try {
    const [p] = await db
      .select()
      .from(galleryPhotos)
      .where(eq(galleryPhotos.showing, true))
      .limit(1);
    id = p?.id ?? 0;
  } finally {
    await close();
  }
  test.skip(!id, "no showing gallery photo");
  await page.goto(`/bespoke?inspired=${id}`);
  await expect(page.getByText("Inspired by", { exact: true })).toBeVisible();
  await expect(
    page.getByText(
      "You came from my gallery — I will see this picture with your enquiry.",
    ),
  ).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByRole("button", { name: "Remove ×" }).click();
  await expect(page.getByText("Inspired by", { exact: true })).toHaveCount(0);
  await page.goto("/bespoke?inspired=999999");
  await expect(page.getByText("Inspired by", { exact: true })).toHaveCount(0);
});

// The form's widths: a phone upright, and on its side (from 768 px and 600 high the flow shows instead).
for (const [w, h] of [
  [402, 902],
  [932, 430],
] as const)
  test(`screenshots at ${w}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/bespoke");
    await page.screenshot({
      path: `.shots/7.1a/bespoke-${w}.png`,
      fullPage: true,
    });
    await page.getByLabel("Full name").fill("Mairi Sinclair");
    await page.locator("#bespoke-phone").fill("07700 900 000");
    await pill(page, /Dietary needs/, "No nuts").click();
    await page
      .getByLabel("Date of the event")
      .fill(addDays(londonDate(new Date()), 9));
    await page.getByRole("button", { name: "Send my enquiry" }).click();
    await page.getByText("I agree to Linda using this").first().waitFor();
    await page.screenshot({
      path: `.shots/7.1a/bespoke-states-${w}.png`,
      fullPage: true,
    });
  });
