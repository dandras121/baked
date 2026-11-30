import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect } from "./client";
import {
  readPagePhotos,
  setPagePhoto,
  updatePagePhoto,
} from "./page-photo-repo";
import { pagePhotos, storedFiles } from "./schema";

const url = process.env.TEST_DATABASE_URL;
const photo = (w: number, h: number) =>
  sharp({ create: { width: w, height: h, channels: 3, background: "#e8b4c8" } })
    .jpeg()
    .toBuffer();

describe.skipIf(!url)("database: page photos (§9.12)", () => {
  const conn = url ? connect(url) : null;
  const db = () => conn!.db;

  beforeAll(async () => {
    await migrate(db(), { migrationsFolder: "drizzle" });
    await db().delete(pagePhotos);
  });
  afterAll(async () => {
    await db().delete(pagePhotos);
    await conn?.close();
  });

  it("Replace stores the site's copy as public media; the focal point goes back to the centre, the description stays", async () => {
    expect(await updatePagePhoto(db(), "about-portrait", { alt: "x" })).toBe(
      false,
    );
    const first = await setPagePhoto(
      db(),
      "about-portrait",
      await photo(1800, 2400),
    );
    if (!first.ok) throw new Error(first.words);
    expect(first.photo.src).toMatch(
      /^\/media\/pages\/about-portrait\/.+\.jpg$/,
    );
    const [file] = await db()
      .select({ type: storedFiles.contentType })
      .from(storedFiles)
      .where(eq(storedFiles.key, first.photo.src.slice("/media/".length)));
    expect(file?.type).toBe("image/jpeg");

    expect(
      await updatePagePhoto(db(), "about-portrait", {
        alt: "  Linda icing a cake ",
        focalX: 1.4,
        focalY: 0.2,
      }),
    ).toBe(true);
    expect((await readPagePhotos(db()))["about-portrait"]).toMatchObject({
      alt: "Linda icing a cake",
      focalX: 1,
      focalY: 0.2,
    });
    const second = await setPagePhoto(
      db(),
      "about-portrait",
      await photo(2000, 1600),
    );
    if (!second.ok) throw new Error(second.words);
    expect(second.photo).toMatchObject({
      alt: "Linda icing a cake",
      focalX: 0.5,
      focalY: 0.5,
    });
    expect(second.photo.src).not.toBe(first.photo.src);
  });

  it("a small or wrong file changes nothing and says so", async () => {
    expect(
      await setPagePhoto(db(), "about-community", await photo(800, 600)),
    ).toEqual({
      ok: false,
      words:
        "That photo is too small — it needs at least 1600 pixels on its long side. Nothing was changed.",
    });
    expect(
      await setPagePhoto(db(), "about-community", Buffer.from("nope")),
    ).toEqual({
      ok: false,
      words: "That file is not a JPG, PNG or HEIC photo. Nothing was changed.",
    });
    expect((await readPagePhotos(db()))["about-community"]).toBeUndefined();
  });
});
