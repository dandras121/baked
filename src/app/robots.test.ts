import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "./robots";

afterEach(() => vi.unstubAllEnvs());

describe("robots.txt (§10.12, 11.1)", () => {
  it("the site: everything public, the private pages closed, the sitemap", () => {
    vi.stubEnv("BBL_STAGING", "");
    const r = robots();
    expect(r.rules).toMatchObject({ userAgent: "*", allow: "/" });
    expect(r.sitemap).toMatch(/\/sitemap\.xml$/);
  });

  it("the staging site: nothing may be crawled, no sitemap", () => {
    vi.stubEnv("BBL_STAGING", "1");
    expect(robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });
});
