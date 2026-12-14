import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchAhead, setPageRouter } from "./page-change";

describe("a held page change fetches its page at the click (fetchAhead)", () => {
  afterEach(() => setPageRouter(null));

  it("asks the router to fetch the page ahead, with its query and #hash", () => {
    const prefetch = vi.fn();
    setPageRouter({ push: vi.fn(), replace: vi.fn(), prefetch });
    fetchAhead("/cakes?occasion=birthday#list");
    expect(prefetch).toHaveBeenCalledWith("/cakes?occasion=birthday#list");
  });

  it("never stops the page change: no router, a router without it, or one that throws", () => {
    expect(() => fetchAhead("/faq")).not.toThrow();
    setPageRouter({ push: vi.fn(), replace: vi.fn() });
    expect(() => fetchAhead("/faq")).not.toThrow();
    setPageRouter({
      push: vi.fn(),
      replace: vi.fn(),
      prefetch: () => {
        throw new Error("offline");
      },
    });
    expect(() => fetchAhead("/faq")).not.toThrow();
  });
});
