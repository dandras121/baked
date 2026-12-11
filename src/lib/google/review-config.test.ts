import { afterEach, describe, expect, it, vi } from "vitest";
import { fallbackSource, liveSite } from "./review-config";

afterEach(() => vi.unstubAllEnvs());

describe("review source on the live and the staging site (§11.4, 11.1)", () => {
  it("the live site never falls back to the sample reviews", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("BBL_STAGING", "");
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "");
    expect(liveSite()).toBe(true);
    expect(fallbackSource()).toBeNull();
  });

  it("the staging site keeps the sample reviews", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("BBL_STAGING", "1");
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "");
    expect(liveSite()).toBe(false);
    expect(fallbackSource()?.kind).toBe("fixture");
  });
});
