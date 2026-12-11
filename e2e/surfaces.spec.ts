import { expect, test, type Locator } from "@playwright/test";

// Bohoka 2026-12-10: on the public site white buttons, fields, pills and boxes have no edge and a soft shadow
// (like “My order”); the cake cards are not touched; the admin keeps its drawn edges.
const look = (el: Locator) =>
  el.evaluate((node) => {
    const cs = getComputedStyle(node);
    return {
      edge: cs.borderTopColor,
      shadow: cs.boxShadow,
      fill: cs.backgroundColor,
    };
  });
const NO_EDGE = "rgba(0, 0, 0, 0)";

test("public site: the search, the filter pills and the text fields have a shadow, no edge", async ({
  page,
}) => {
  await page.goto("/cakes");
  const search = page.getByRole("searchbox").locator("..");
  for (const el of [
    search,
    page.getByRole("button", { name: "Birthdays", exact: true }),
  ]) {
    const s = await look(el);
    expect(s.edge).toBe(NO_EDGE);
    expect(s.shadow).not.toBe("none");
    expect(s.fill).toBe("rgb(255, 255, 255)");
  }

  await page.goto("/contact");
  const box = page.getByLabel("Your name").locator("..");
  const s = await look(box);
  expect(s.edge).toBe(NO_EDGE);
  expect(s.shadow).not.toBe("none");
});

test("public site: a field shows an ink edge only while it has the keyboard focus", async ({
  page,
}) => {
  await page.goto("/contact");
  const name = page.getByLabel("Your name");
  await name.focus();
  expect((await look(name.locator(".."))).edge).toBe("rgb(36, 27, 51)");
});

test("admin: the fields keep their drawn edge and have no shadow", async ({
  page,
}) => {
  await page.goto("/admin/sign-in");
  const field = page.locator("[data-no-motion] input:visible").first();
  const s = await look(field.locator(".."));
  expect(s.edge).not.toBe(NO_EDGE);
  expect(s.shadow).toBe("none");
});

test("/cakes and /gallery “Show the next …”: plain text on the tablet and desktop (no shadow); on the phone the white button stays (Bohoka 2026-12-11)", async ({
  page,
}, testInfo) => {
  for (const path of ["/cakes", "/gallery"]) {
    await page.goto(path);
    const more = page.getByRole("link", { name: /^Show the next/ });
    await more.scrollIntoViewIfNeeded();
    const s = await look(more);
    if (testInfo.project.name === "phone") expect(s.shadow).not.toBe("none");
    else {
      expect(s.shadow).toBe("none");
      expect(s.fill).toBe("rgba(0, 0, 0, 0)");
    }
  }
});
