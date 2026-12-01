import { describe, expect, it } from "vitest";
import {
  accountEmail,
  authUrl,
  exchangeCode,
  googleConfig,
  listBusinesses,
  refreshAccess,
  seal,
  unseal,
  type GoogleConfig,
} from "./oauth";

const real: GoogleConfig = {
  clientId: "cid",
  clientSecret: "secret",
  simulated: false,
  endpoints: {
    auth: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    revoke: "https://oauth2.googleapis.com/revoke",
    userinfo: "https://openidconnect.googleapis.com/v1/userinfo",
    accounts: "https://mybusinessaccountmanagement.googleapis.com/v1/accounts",
    locations: "https://mybusinessbusinessinformation.googleapis.com/v1",
    reviews: "https://mybusiness.googleapis.com/v4",
  },
};
const origin = "https://www.bakedbylinda.co.uk";

function recorder(answers: unknown[]) {
  const asked: { url: string; init?: RequestInit }[] = [];
  const fake = (async (url: URL | string, init?: RequestInit) => {
    asked.push({ url: String(url), init });
    return new Response(JSON.stringify(answers[asked.length - 1] ?? {}));
  }) as typeof fetch;
  return { fake, asked };
}

describe("§9.12 Connect Google (OAuth, simulated answers)", () => {
  it("the sign-in address: the client, the callback, offline access with consent, business.manage, the state", () => {
    const u = new URL(authUrl(real, origin, "st4te"));
    expect(u.origin + u.pathname).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth",
    );
    expect(Object.fromEntries(u.searchParams)).toEqual({
      client_id: "cid",
      redirect_uri: "https://www.bakedbylinda.co.uk/api/google/callback",
      response_type: "code",
      scope: "https://www.googleapis.com/auth/business.manage openid email",
      access_type: "offline",
      prompt: "consent",
      state: "st4te",
    });
  });

  it("the code becomes tokens; a refresh gives an access token; the e-mail", async () => {
    const r = recorder([
      { access_token: "a1", refresh_token: "r1" },
      { access_token: "a2" },
      { email: "linda@example.com" },
    ]);
    expect(await exchangeCode(real, origin, "c0de", r.fake)).toEqual({
      accessToken: "a1",
      refreshToken: "r1",
    });
    const body = new URLSearchParams(String(r.asked[0].init?.body));
    expect(Object.fromEntries(body)).toMatchObject({
      code: "c0de",
      grant_type: "authorization_code",
      redirect_uri: "https://www.bakedbylinda.co.uk/api/google/callback",
    });
    expect(await refreshAccess(real, "r1", r.fake)).toBe("a2");
    expect(await accountEmail(real, "a2", r.fake)).toBe("linda@example.com");
  });

  it("every business of every account, as the reviews API names it", async () => {
    const r = recorder([
      { accounts: [{ name: "accounts/1" }] },
      {
        locations: [
          {
            name: "locations/9",
            title: "Baked by Linda",
            storefrontAddress: {
              addressLines: ["20 Church View"],
              locality: "Winchburgh",
              postalCode: "EH52 6SZ",
            },
            metadata: { mapsUri: "https://maps.google.com/?cid=9" },
          },
        ],
      },
    ]);
    expect(await listBusinesses(real, "a", r.fake)).toEqual([
      {
        location: "accounts/1/locations/9",
        title: "Baked by Linda",
        address: "20 Church View, Winchburgh, EH52 6SZ",
        mapsUri: "https://maps.google.com/?cid=9",
      },
    ]);
    expect(r.asked[1].url).toBe(
      "https://mybusinessbusinessinformation.googleapis.com/v1/accounts/1/locations?readMask=name%2Ctitle%2CstorefrontAddress%2Cmetadata&pageSize=100",
    );
  });

  it("the refresh token is sealed at rest; a changed seal does not open", () => {
    const sealed = seal("refresh-token");
    expect(sealed).not.toContain("refresh-token");
    expect(unseal(sealed)).toBe("refresh-token");
    const [iv, tag, body] = sealed.split(".");
    expect(() =>
      unseal(
        [iv, tag, body.slice(0, -2) + (body.endsWith("A") ? "BB" : "AA")].join(
          ".",
        ),
      ),
    ).toThrow();
  });

  it("without a client id, the simulated Google — never on the live site", () => {
    const keep = { ...process.env };
    try {
      delete process.env.GOOGLE_CLIENT_ID;
      delete process.env.VERCEL_ENV;
      expect(googleConfig("http://localhost:3000")?.endpoints.auth).toBe(
        "http://localhost:3000/dev/google/auth",
      );
      process.env.VERCEL_ENV = "production";
      expect(googleConfig("https://x")).toBeNull();
    } finally {
      process.env = keep;
    }
  });
});
