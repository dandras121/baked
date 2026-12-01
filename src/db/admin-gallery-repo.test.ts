import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, like } from "drizzle-orm";
import sharp from "sharp";
import {
  addGalleryPhoto,
  adminGalleryList,
  deleteGalleryPhoto,
  replaceGalleryPhoto,
  reorderGallery,
  reorderHome,
  saveGalleryPhoto,
  toggleHome,
} from "./admin-gallery-repo";
import { connect } from "./client";
import { enquiries, galleryPhotos } from "./schema";

const jpeg = (w = 1800, h = 1800) =>
  sharp({ create: { width: w, height: h, channels: 3, background: "#b4c8e8" } })
    .jpeg()
    .toBuffer();
const form = {
  caption: "Digger birthday · 2025",
  occasion: "kids",
  alt: "",
  showing: true,
  onHome: false,
  focalX: 0.5,
  focalY: 0.5,
};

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
    await db().delete(enquiries).where(like(enquiries.reference, "ZZ-%"));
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

  it("Add photos: on top, hidden, not on Home, no caption; Replace keeps the rest and centres the focal point", async () => {
    const r = await addGalleryPhoto(db(), await jpeg());
    if (!r.ok) throw new Error(r.words);
    expect(r.photo).toMatchObject({
      caption: "",
      showing: false,
      homeOrder: null,
      position: 1,
    });
    expect(r.photo.imagePath).toMatch(/^\/media\/gallery\/.+\.jpg$/);
    expect((await adminGalleryList(db())).map((p) => p.id)).toEqual([
      r.photo.id,
      ...ids,
    ]);
    expect(await addGalleryPhoto(db(), await jpeg(800, 600))).toEqual({
      ok: false,
      words:
        "That photo is too small — it needs at least 1600 pixels on its long side. Nothing was added.",
    });

    await saveGalleryPhoto(db(), r.photo.id, {
      ...form,
      focalX: 0.2,
      focalY: 0.8,
    });
    const again = await replaceGalleryPhoto(db(), r.photo.id, await jpeg());
    if (!again.ok) throw new Error(again.words);
    expect(again.photo).toMatchObject({
      caption: form.caption,
      focalX: 0.5,
      focalY: 0.5,
      showing: true,
    });
    expect(again.photo.imagePath).not.toBe(r.photo.imagePath);
  });

  it("Save: Show on Home adds it at the end, a fifth is refused; Hidden takes it off Home and the rest close up", async () => {
    for (const id of ids.slice(0, 3)) await toggleHome(db(), id);
    expect(
      await saveGalleryPhoto(db(), ids[3], { ...form, onHome: true }),
    ).toBe("saved");
    expect(await picks()).toEqual(ids.slice(0, 4));
    expect(
      await saveGalleryPhoto(db(), ids[4], { ...form, onHome: true }),
    ).toBe("full");
    expect(
      await saveGalleryPhoto(db(), ids[0], {
        ...form,
        showing: false,
        onHome: true,
      }),
    ).toBe("saved");
    expect(await picks()).toEqual(ids.slice(1, 4));
    // Saving a pick keeps its place.
    expect(
      await saveGalleryPhoto(db(), ids[2], { ...form, onHome: true }),
    ).toBe("saved");
    expect(await picks()).toEqual(ids.slice(1, 4));
    expect(await saveGalleryPhoto(db(), 999999, form)).toBe("gone");
  });

  it("Delete: gone from the list and Home; an enquiry inspired by it keeps the caption", async () => {
    await toggleHome(db(), ids[0]);
    await toggleHome(db(), ids[1]);
    const [e] = await db()
      .insert(enquiries)
      .values({
        reference: "ZZ-1",
        token: `zz-${Date.now()}`,
        formKey: `zz-${Date.now()}`,
        answers: {},
        name: "Mairi Sinclair",
        inspiredPhotoId: ids[0],
      })
      .returning({ id: enquiries.id });
    expect(await deleteGalleryPhoto(db(), ids[0])).toBe(true);
    const list = await adminGalleryList(db());
    expect(list.map((p) => [p.id, p.position])).toEqual(
      ids.slice(1).map((id, i) => [id, i + 1]),
    );
    expect(await picks()).toEqual([ids[1]]);
    const [kept] = await db()
      .select()
      .from(enquiries)
      .where(eq(enquiries.id, e.id));
    expect([kept.inspiredPhotoId, kept.inspiredCaption]).toEqual([
      null,
      "Photo 1",
    ]);
    expect(await deleteGalleryPhoto(db(), ids[0])).toBe(false);
  });
});
