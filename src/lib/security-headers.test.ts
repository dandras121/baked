import { describe, expect, it } from "vitest";
import {
  contentSecurityPolicy,
  securityHeaders,
  where,
} from "./security-headers";

const header = (at: Parameters<typeof securityHeaders>[0], key: string) =>
  securityHeaders(at).find((h) => h.key === key)?.value;

describe("security headers (§10.14)", () => {
  it("knows where it runs", () => {
    expect(where({ NODE_ENV: "development" } as NodeJS.ProcessEnv)).toBe(
      "development",
    );
    expect(
      where({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
      } as NodeJS.ProcessEnv),
    ).toBe("production");
    expect(
      where({
        NODE_ENV: "production",
        VERCEL_ENV: "preview",
      } as NodeJS.ProcessEnv),
    ).toBe("preview");
    expect(where({ NODE_ENV: "production" } as NodeJS.ProcessEnv)).toBe(
      "local",
    );
  });

  it("no site may frame a page; Stripe's fields and wallets are allowed", () => {
    const csp = contentSecurityPolicy("production");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain(
      "script-src 'self' 'unsafe-inline' https://js.stripe.com",
    );
    expect(csp).toContain("https://hooks.stripe.com");
    expect(csp).toContain("connect-src 'self' https://api.stripe.com");
    expect(csp).toContain("object-src 'none'");
    expect(header("production", "X-Frame-Options")).toBe("DENY");
    expect(header("production", "X-Content-Type-Options")).toBe("nosniff");
  });

  it("HTTPS only on the live site; the preview toolbar only on previews; eval only in development", () => {
    expect(header("production", "Strict-Transport-Security")).toMatch(
      /^max-age=/,
    );
    expect(header("preview", "Strict-Transport-Security")).toBeUndefined();
    expect(contentSecurityPolicy("production")).toContain(
      "upgrade-insecure-requests",
    );
    expect(contentSecurityPolicy("local")).not.toContain(
      "upgrade-insecure-requests",
    );
    expect(contentSecurityPolicy("preview")).toContain("https://vercel.live");
    expect(contentSecurityPolicy("production")).not.toContain("vercel.live");
    expect(contentSecurityPolicy("development")).toContain("'unsafe-eval'");
    expect(contentSecurityPolicy("production")).not.toContain("'unsafe-eval'");
  });
});
