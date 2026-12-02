import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { eq, like } from "drizzle-orm";
import { connect } from "../src/db/client";
import { adminLog, adminSessions, teamMembers } from "../src/db/schema";
import { sessionHash } from "../src/lib/admin/sign-in";
import { settled, signIn } from "./admin-helpers";

// Slice 9.7e: Team and access (§9.15; 944:8721, phone 1251:10026, Edit 1801:13103) — the people with their roles,
// “You” as a label, Change access (Helper · Owner), Edit name and e-mail, Remove from the team, the roles card and
// Signed in right now with Sign out. Its own people, removed afterwards.
const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const DOMAIN = "teame2e.example";

async function helperWithDevice(first: string) {
  const { db, close } = connect();
  try {
    const name = `${first} Teamtest${stamp}`;
    const [m] = await db
      .insert(teamMembers)
      .values({
        name,
        email: `${first.toLowerCase()}-${stamp}@${DOMAIN}`,
        role: "helper",
      })
      .returning();
    const now = new Date();
    await db.insert(adminSessions).values({
      idHash: sessionHash(`team-e2e-${first}-${stamp}`),
      memberId: m.id,
      createdAt: now,
      expiresAt: new Date(now.getTime() + 86_400_000),
      lastUsedAt: new Date(now.getTime() - 3 * 86_400_000),
      device: "Safari on iPhone",
      place: "Bathgate",
    });
    return name;
  } finally {
    await close();
  }
}

test.afterAll(async () => {
  const { db, close } = connect();
  try {
    await db
      .delete(teamMembers)
      .where(like(teamMembers.email, `%-${stamp}@${DOMAIN}`));
    await db.delete(adminLog).where(like(adminLog.what, `%Teamtest${stamp}%`));
  } finally {
    await close();
  }
});

test("the screen: you as a label, the others with Change access, both cards; no overflow; axe", async ({
  page,
}) => {
  const fiona = await helperWithDevice("Fiona");
  const mine = await signIn(page, "Tess");
  await page.goto("/admin/team");
  await expect(
    page.getByRole("heading", { name: "Team", level: 1 }),
  ).toBeVisible();
  await expect(page.getByText(/^\d+ people can sign in$/)).toBeVisible();

  const me = page.getByRole("listitem").filter({ hasText: mine });
  await expect(me.getByText("You", { exact: true })).toBeVisible();
  await expect(me.getByRole("button")).toHaveCount(0);

  const row = page.getByRole("listitem").filter({ hasText: fiona });
  await expect(row.getByText("Helper", { exact: true })).toBeVisible();
  await expect(row.getByText("Today and orders only")).toBeVisible();
  await expect(
    row.getByRole("button", { name: `Change access: ${fiona}` }),
  ).toBeVisible();

  const roles = page.getByRole("region", { name: "What each role may do" });
  await expect(
    roles.getByText("Everything, including money, settings and access."),
  ).toBeVisible();
  await expect(
    roles.getByText(/A helper never sees a card number/),
  ).toBeVisible();

  const devices = page.getByRole("region", { name: "Signed in right now" });
  await expect(devices.getByText("This device")).toBeVisible();
  await expect(
    devices.getByText("Fiona · Safari on iPhone").first(),
  ).toBeVisible();
  await expect(
    devices.getByText("Bathgate · last used 3 days ago").first(),
  ).toBeVisible();

  const wide = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(wide).toBeLessThanOrEqual(0);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(results.violations).toEqual([]);
});

test("a Helper is sent to Today", async ({ page }) => {
  await signIn(page, "Hana", "helper");
  await page.goto("/admin/team");
  await expect(page).toHaveURL(/\/admin\/today\?for=owner$/);
});

test.describe("changes (shared data: desktop only, serial)", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "desktop", "Shared data: one viewport");
  });

  test("Change access → Owner and back; Edit name and e-mail; an address on the team is refused", async ({
    page,
  }) => {
    const ross = await helperWithDevice("Ross");
    const owner = await signIn(page, "Tom");
    await page.goto("/admin/team");
    const row = () =>
      page
        .getByRole("listitem")
        .filter({ hasText: `${DOMAIN}` })
        .filter({ hasText: "Ross" });

    await row()
      .getByRole("button", { name: /Change access/ })
      .click();
    const dialog = page.getByRole("dialog", { name: "Ross’s access" });
    await expect(dialog.getByRole("radio", { name: /Helper/ })).toBeChecked();
    await expect(dialog.getByRole("button", { name: "Save" })).toBeDisabled();
    await dialog.getByRole("radio", { name: /Owner/ }).check();
    await settled(page);
    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .include("dialog[open]")
      .analyze();
    expect(axe.violations).toEqual([]);
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(
      page.getByText("Saved — Ross is an Owner from their next click."),
    ).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(row().getByText("Owner", { exact: true })).toBeVisible();

    await row()
      .getByRole("button", { name: /Change access/ })
      .click();
    await dialog.getByRole("radio", { name: /Helper/ }).check();
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(
      page.getByText("Saved — Ross is a Helper from their next click."),
    ).toBeVisible();

    // Edit, reached from Change access.
    await row()
      .getByRole("button", { name: /Change access/ })
      .click();
    await dialog.getByRole("button", { name: "Edit name and e-mail" }).click();
    const edit = page.getByRole("dialog", { name: "Edit Ross" });
    await expect(edit.getByLabel("Name")).toHaveValue(ross);
    await edit.getByLabel("E-mail").fill(owner);
    await edit.getByRole("button", { name: "Save" }).click();
    await expect(
      edit.getByText(
        "That address is already on the team — nothing was saved.",
      ),
    ).toBeVisible();
    await edit.getByLabel("Name").fill("R");
    await edit.getByLabel("E-mail").fill(`ross.new-${stamp}@${DOMAIN}`);
    await edit.getByRole("button", { name: "Save" }).click();
    await expect(edit.getByText("Between 2 and 80 characters.")).toBeVisible();
    await edit.getByLabel("Name").fill(`Ross Kerr Teamtest${stamp}`);
    await edit.getByRole("button", { name: "Save" }).click();
    await expect(edit).toBeHidden();
    await expect(page.getByText(`ross.new-${stamp}@${DOMAIN}`)).toBeVisible();
    await expect(
      page.getByText(`Ross Kerr Teamtest${stamp}`).first(),
    ).toBeVisible();
  });

  test("Sign out a device; Remove from the team signs them out everywhere", async ({
    page,
  }) => {
    const iona = await helperWithDevice("Iona");
    await signIn(page, "Toby");
    await page.goto("/admin/team");
    const devices = page.getByRole("region", { name: "Signed in right now" });
    const before = await devices
      .getByRole("button", { name: "Sign out: Iona · Safari on iPhone" })
      .count();
    expect(before).toBe(1);
    await devices
      .getByRole("button", { name: "Sign out: Iona · Safari on iPhone" })
      .click();
    await expect(
      page.getByText("Signed out: Iona · Safari on iPhone."),
    ).toBeVisible();
    await expect(
      devices.getByRole("button", {
        name: "Sign out: Iona · Safari on iPhone",
      }),
    ).toHaveCount(0);

    const row = page.getByRole("listitem").filter({ hasText: iona });
    await row.getByRole("button", { name: /Change access/ }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Remove from the team" })
      .click();
    const confirm = page.getByRole("dialog", {
      name: "Remove Iona from the team?",
    });
    await expect(
      confirm.getByText("Iona will be signed out on all devices now."),
    ).toBeVisible();
    await confirm.getByRole("button", { name: "Not now" }).click();
    await expect(row).toBeVisible();

    await row.getByRole("button", { name: /Change access/ }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Remove from the team" })
      .click();
    await confirm.getByRole("button", { name: "Remove from the team" }).click();
    await expect(
      page.getByText(`${iona} is no longer on the team and is signed out.`),
    ).toBeVisible();
    await expect(row).toHaveCount(0);
    const { db, close } = connect();
    try {
      const left = await db
        .select()
        .from(teamMembers)
        .where(eq(teamMembers.name, iona));
      expect(left).toHaveLength(0);
    } finally {
      await close();
    }
  });

  test("your own device: Sign out ends your session", async ({ page }) => {
    await signIn(page, "Tilly");
    await page.goto("/admin/team");
    await page
      .getByRole("region", { name: "Signed in right now" })
      .getByRole("button", { name: "Sign out: this device" })
      .click();
    await expect(page).toHaveURL(/\/admin\/sign-in/);
  });
});
