import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect } from "./client";
import {
  chooseBusiness,
  readConnection,
  removeConnection,
  saveConnection,
} from "./google-connection-repo";
import { googleConnection } from "./schema";

const url = process.env.TEST_DATABASE_URL;
const b = (n: number) => ({
  location: `accounts/1/locations/${n}`,
  title: `Business ${n}`,
  address: null,
  mapsUri: `https://maps.google.com/?cid=${n}`,
});

describe.skipIf(!url)("database: the Google connection (§9.12)", () => {
  const conn = url ? connect(url) : null;
  const db = () => conn!.db;
  beforeAll(async () => {
    await migrate(db(), { migrationsFolder: "drizzle" });
    await db().delete(googleConnection);
  });
  afterAll(async () => {
    await db().delete(googleConnection);
    await conn?.close();
  });

  it("one business is chosen at once; the token is sealed; Disconnect gives it back for Google", async () => {
    await saveConnection(db(), {
      email: "linda@example.com",
      refreshToken: "refresh-token-one",
      businesses: [b(9)],
    });
    expect(await readConnection(db())).toEqual({
      email: "linda@example.com",
      location: "accounts/1/locations/9",
      title: "Business 9",
      mapsUri: "https://maps.google.com/?cid=9",
      choices: [],
    });
    const [row] = await db().select().from(googleConnection);
    expect(row.refreshToken).not.toContain("refresh-token-one");
    expect(await removeConnection(db())).toBe("refresh-token-one");
    expect(await readConnection(db())).toBeNull();
    expect(await removeConnection(db())).toBeNull();
  });

  it("several businesses wait for Linda's choice; only one of them can be chosen", async () => {
    await saveConnection(db(), {
      email: "linda@example.com",
      refreshToken: "r2",
      businesses: [b(1), b(2)],
    });
    expect(await readConnection(db())).toMatchObject({
      location: null,
      choices: [b(1), b(2)],
    });
    expect(await chooseBusiness(db(), "accounts/1/locations/3")).toBe(false);
    expect(await chooseBusiness(db(), "accounts/1/locations/2")).toBe(true);
    expect(await readConnection(db())).toMatchObject({
      location: "accounts/1/locations/2",
      title: "Business 2",
      choices: [],
    });
  });
});
