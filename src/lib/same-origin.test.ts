import { describe, expect, it } from "vitest";
import { fromThisSite } from "./same-origin";

const post = (headers: Record<string, string>) =>
  new Request("https://bakedbylinda.co.uk/api/pictures", {
    method: "POST",
    headers: { host: "bakedbylinda.co.uk", ...headers },
  });

describe("CSRF: a POST must come from this site (§10.14)", () => {
  it("the site's own pages pass", () => {
    expect(fromThisSite(post({ "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(fromThisSite(post({ origin: "https://bakedbylinda.co.uk" }))).toBe(
      true,
    );
  });
  it("another site's form or script is refused", () => {
    expect(fromThisSite(post({ "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(fromThisSite(post({ "sec-fetch-site": "same-site" }))).toBe(false);
    expect(fromThisSite(post({ origin: "https://evil.example" }))).toBe(false);
    expect(fromThisSite(post({ origin: "null" }))).toBe(false);
  });
  it("a request without browser headers (a server, a test client) is not a forged visitor request", () => {
    expect(fromThisSite(post({}))).toBe(true);
  });
});
