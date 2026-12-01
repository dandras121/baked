// Connect Google (§9.12, Decided 2026-10-22; Bohoka 2026-12-01 „A”): Linda signs in with Google (OAuth 2.0, scope
// business.manage), the site keeps a refresh token (encrypted) and asks for a short-lived access token before each
// sync. Every Google address is configuration: without GOOGLE_CLIENT_ID (development, previews) the site's own
// simulated Google answers at /dev/google — never on the live site.
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { liveSite } from "./review-config";

/** The one-time state of a sign-in (httpOnly cookie, ten minutes). */
export const STATE_COOKIE = "bbl_google_state";

export const SCOPE =
  "https://www.googleapis.com/auth/business.manage openid email";
type Fetch = typeof fetch;

export type GoogleEndpoints = {
  auth: string;
  token: string;
  revoke: string;
  userinfo: string;
  accounts: string;
  /** `${locations}/{account}/locations` */
  locations: string;
  /** `${reviews}/accounts/{a}/locations/{l}/reviews` */
  reviews: string;
};

const REAL: GoogleEndpoints = {
  auth: "https://accounts.google.com/o/oauth2/v2/auth",
  token: "https://oauth2.googleapis.com/token",
  revoke: "https://oauth2.googleapis.com/revoke",
  userinfo: "https://openidconnect.googleapis.com/v1/userinfo",
  accounts: "https://mybusinessaccountmanagement.googleapis.com/v1/accounts",
  locations: "https://mybusinessbusinessinformation.googleapis.com/v1",
  reviews: "https://mybusiness.googleapis.com/v4",
};

export type GoogleConfig = {
  clientId: string;
  clientSecret: string;
  endpoints: GoogleEndpoints;
  simulated: boolean;
};

/** The simulated Google (development and previews only, when no client id is set). */
export const simulatedGoogle = () =>
  !process.env.GOOGLE_CLIENT_ID && !liveSite();

/** Google's addresses and the site's client; null when Connect Google is not available here. */
export function googleConfig(origin: string): GoogleConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (clientId && clientSecret)
    return { clientId, clientSecret, endpoints: REAL, simulated: false };
  if (!simulatedGoogle()) return null;
  const base = `${origin}/dev/google`;
  return {
    clientId: "simulated-client",
    clientSecret: "simulated-secret",
    simulated: true,
    endpoints: {
      auth: `${base}/auth`,
      token: `${base}/token`,
      revoke: `${base}/revoke`,
      userinfo: `${base}/userinfo`,
      accounts: `${base}/accounts`,
      locations: `${base}/v1`,
      reviews: `${base}/v4`,
    },
  };
}

/** Where Google sends Linda back. */
export const redirectUri = (origin: string) => `${origin}/api/google/callback`;

export function authUrl(c: GoogleConfig, origin: string, state: string) {
  const u = new URL(c.endpoints.auth);
  u.searchParams.set("client_id", c.clientId);
  u.searchParams.set("redirect_uri", redirectUri(origin));
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", SCOPE);
  u.searchParams.set("access_type", "offline");
  u.searchParams.set("prompt", "consent");
  u.searchParams.set("state", state);
  return u.toString();
}

export class GoogleError extends Error {}

async function call(res: Response, what: string) {
  if (!res.ok) throw new GoogleError(`${what}: ${res.status}`);
  return res.json();
}

/** The code from the callback → tokens (the refresh token only on the first consent, so prompt=consent). */
export async function exchangeCode(
  c: GoogleConfig,
  origin: string,
  code: string,
  get: Fetch = fetch,
): Promise<{ accessToken: string; refreshToken: string }> {
  const t = (await call(
    await get(c.endpoints.token, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: c.clientId,
        client_secret: c.clientSecret,
        redirect_uri: redirectUri(origin),
        grant_type: "authorization_code",
      }),
    }),
    "token",
  )) as { access_token?: string; refresh_token?: string };
  if (!t.access_token || !t.refresh_token)
    throw new GoogleError("token: no refresh token");
  return { accessToken: t.access_token, refreshToken: t.refresh_token };
}

/** A fresh access token for a sync. */
export async function refreshAccess(
  c: GoogleConfig,
  refreshToken: string,
  get: Fetch = fetch,
): Promise<string> {
  const t = (await call(
    await get(c.endpoints.token, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        refresh_token: refreshToken,
        client_id: c.clientId,
        client_secret: c.clientSecret,
        grant_type: "refresh_token",
      }),
    }),
    "refresh",
  )) as { access_token?: string };
  if (!t.access_token) throw new GoogleError("refresh: no access token");
  return t.access_token;
}

/** Disconnect: Google forgets the site's access (a failure here still disconnects the site). */
export async function revoke(
  c: GoogleConfig,
  token: string,
  get: Fetch = fetch,
) {
  await get(c.endpoints.revoke, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }),
  }).catch(() => undefined);
}

export async function accountEmail(
  c: GoogleConfig,
  access: string,
  get: Fetch = fetch,
) {
  const u = (await call(
    await get(c.endpoints.userinfo, {
      headers: { Authorization: `Bearer ${access}` },
    }),
    "userinfo",
  )) as { email?: string };
  return u.email ?? "your Google account";
}

export type Business = {
  /** The reviews API's name: accounts/{a}/locations/{l}. */
  location: string;
  title: string;
  address: string | null;
  /** Its page on Google Maps (the rating line's link). */
  mapsUri: string | null;
};

/** Every business the account manages, across its accounts. */
export async function listBusinesses(
  c: GoogleConfig,
  access: string,
  get: Fetch = fetch,
): Promise<Business[]> {
  const auth = { headers: { Authorization: `Bearer ${access}` } };
  const { accounts = [] } = (await call(
    await get(c.endpoints.accounts, auth),
    "accounts",
  )) as {
    accounts?: { name: string }[];
  };
  const out: Business[] = [];
  for (const a of accounts) {
    const url = new URL(`${c.endpoints.locations}/${a.name}/locations`);
    url.searchParams.set("readMask", "name,title,storefrontAddress,metadata");
    url.searchParams.set("pageSize", "100");
    const { locations = [] } = (await call(
      await get(url, auth),
      "locations",
    )) as {
      locations?: {
        name: string;
        title?: string;
        storefrontAddress?: {
          addressLines?: string[];
          locality?: string;
          postalCode?: string;
        };
        metadata?: { mapsUri?: string };
      }[];
    };
    for (const l of locations) {
      const addr = l.storefrontAddress;
      out.push({
        location: `${a.name}/${l.name}`,
        title: l.title ?? "Your business",
        address: addr
          ? [...(addr.addressLines ?? []), addr.locality, addr.postalCode]
              .filter(Boolean)
              .join(", ")
          : null,
        mapsUri: l.metadata?.mapsUri ?? null,
      });
    }
  }
  return out;
}

/** The refresh token at rest (AES-256-GCM): the key is GOOGLE_TOKEN_KEY, or — not live — one derived for tests. */
function key(): Buffer {
  const k = process.env.GOOGLE_TOKEN_KEY;
  if (k) return createHash("sha256").update(k).digest();
  if (liveSite()) throw new GoogleError("GOOGLE_TOKEN_KEY is not set");
  return createHash("sha256").update("bbl-development-only").digest();
}

export function seal(text: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body]
    .map((b) => b.toString("base64url"))
    .join(".");
}

export function unseal(sealed: string): string {
  const [iv, tag, body] = sealed
    .split(".")
    .map((p) => Buffer.from(p, "base64url"));
  const d = createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(body), d.final()]).toString("utf8");
}
