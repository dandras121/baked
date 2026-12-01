import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  adminGalleryList,
  reorderGallery,
  reorderHome,
  toggleHome,
} from "./admin-gallery-repo";
import { connect } from "./client";
import { galleryPhotos } from "./schema";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("database: the admin Gallery (§9.18)", () => {
  const conn = url ? connect(url) : null;
  const db = () => conn!.db;
  let ids: number[] = [];

  beforeAll(async () => {
    await migrate(db(), { migrationsFolder: "drizzle" });
  });
  beforeEach(async () => {
    await db().delete(galleryPhotos);
    const rows = await db()
      .insert(galleryPhotos)
      .values(
        [1, 2, 3, 4, 5, 6].map((i) => ({
          caption: `Photo ${i}`,
          showing: i !== 6,
          position: i,
        })),
      )
      .returning({ id: galleryPhotos.id });
    ids = rows.map((r) => r.id);
  });
  afterAll(async () => {
    await db().delete(galleryPhotos);
    await conn?.close();
  });

  const picks = async () =>
    (await adminGalleryList(db()))
      .filter((p) => p.homeOrder !== null)
      .sort((a, b) => a.homeOrder! - b.homeOrder!)
      .map((p) => p.id);

  it("the star: added at the end up to four; a fifth and a hidden photo change nothing; off closes the gap", async () => {
    for (const id of ids.slice(0, 4))
      expect(await toggleHome(db(), id)).toBe("added");
    expect(await picks()).toEqual(ids.slice(0, 4));
    expect(await toggleHome(db(), ids[4])).toBe("full");
    expect(await toggleHome(db(), ids[1])).toBe("removed");
    expect(await picks()).toEqual([ids[0], ids[2], ids[3]]);
    expect(
      (await adminGalleryList(db())).find((p) => p.id === ids[3])?.homeOrder,
    ).toBe(3);
    expect(await toggleHome(db(), ids[5])).toBe("hidden");
    expect(await toggleHome(db(), 999999)).toBe("gone");
  });

  it("ON HOME and ALL PHOTOS reorder; a list that does not match is refused", async () => {
    for (const id of ids.slice(0, 3)) await toggleHome(db(), id);
    expect(await reorderHome(db(), [ids[2], ids[0], ids[1]])).toBe(true);
    expect(await picks()).toEqual([ids[2], ids[0], ids[1]]);
    expect(await reorderHome(db(), [ids[2], ids[0]])).toBe(false);

    const reversed = [...ids].reverse();
    expect(await reorderGallery(db(), reversed)).toBe(true);
    expect((await adminGalleryList(db())).map((p) => p.id)).toEqual(reversed);
    expect(await reorderGallery(db(), reversed.slice(1))).toBe(false);
  });
});
