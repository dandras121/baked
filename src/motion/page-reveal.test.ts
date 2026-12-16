import { afterEach, describe, expect, it, vi } from "vitest";
import {
  onPageSwap,
  provideReveal,
  REVEAL_NOTE,
  revealCameBack,
  revealClock,
  revealKind,
  takeSteady,
  type RevealNote,
} from "./page-reveal";

const link = (from: string, to: string, type: string | null = "push") =>
  revealKind({ from, to, type, going: [] });

describe("a page that loads whole: which kind opens it (Bohoka's video 2026-12-16)", () => {
  it("a link inside the site, or the site going on to its new version's page: the rise", () => {
    expect(link("/gallery", "/bespoke")).toBe("rise");
    expect(link("/gallery", "/bespoke", "replace")).toBe("rise");
    expect(link("/order", "/order/when")).toBe("rise");
  });

  it("Back, Forward or a reload: none (as inside the app)", () => {
    for (const type of ["traverse", "reload", null])
      expect(link("/gallery", "/bespoke", type)).toBeNull();
  });

  it("the same page, or one checkout step to the next: none (the step's own rise runs)", () => {
    expect(link("/cakes", "/cakes")).toBeNull();
    expect(link("/order/when", "/order/details")).toBeNull();
    expect(link("/order/details/", "/order/pay")).toBeNull();
    expect(link("/order/pay", "/order/when")).toBeNull();
  });

  it("a motion going on as the page is left: its kind, the menu before a card before the rise", () => {
    const go = (going: ("rise" | "menu" | "card")[], type = "push") =>
      revealKind({ from: "/cakes", to: "/cakes/the-lothian", type, going });
    expect(go(["card"])).toBe("card");
    expect(go(["rise", "card"])).toBe("card");
    expect(go(["card", "menu", "rise"])).toBe("menu");
    expect(go(["card"], "traverse")).toBeNull();
    // The menu choosing the page it is on: it still closes over the page.
    expect(
      revealKind({
        from: "/cakes",
        to: "/cakes",
        type: "replace",
        going: ["menu"],
      }),
    ).toBe("menu");
  });

  it("the clock both pages share is the wall clock", () => {
    expect(Math.abs(revealClock() - Date.now())).toBeLessThan(100);
  });
});

class FakeElement {
  style = { viewTransitionName: "" };
}

function fakePage(o: {
  path: string;
  reduced?: boolean;
  bars?: boolean;
  storage?: "refuses";
}) {
  const store = new Map<string, string>();
  const attrs = new Set<string>();
  vi.stubGlobal("sessionStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (o.storage === "refuses") throw new Error("QuotaExceededError");
      store.set(k, v);
    },
    removeItem: (k: string) => void store.delete(k),
  });
  vi.stubGlobal("location", new URL(`https://bakedbylinda.co.uk${o.path}`));
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: !!o.reduced && q.includes("reduce"),
  }));
  vi.stubGlobal("HTMLElement", FakeElement);
  vi.stubGlobal("SVGElement", class {});
  const cookie = o.bars ? new FakeElement() : null;
  const order = o.bars ? new FakeElement() : null;
  vi.stubGlobal("document", {
    documentElement: {
      dataset: {},
      hasAttribute: (n: string) => attrs.has(n),
      removeAttribute: (n: string) => void attrs.delete(n),
    },
    querySelector: (s: string) =>
      s === "[data-cookie-bar]"
        ? cookie
        : s === "[data-my-order-button]"
          ? order
          : null,
  });
  const note = () => {
    const v = store.get(REVEAL_NOTE);
    return v ? (JSON.parse(v) as RevealNote) : null;
  };
  return { store, attrs, cookie, order, note };
}

function leave(url: string, type = "push", vt = true) {
  const skipTransition = vi.fn();
  onPageSwap({
    viewTransition: vt ? { skipTransition } : null,
    activation: { entry: { url }, navigationType: type },
  } as unknown as Event);
  return skipTransition;
}

describe("a page that loads whole: the page being left (pageswap)", () => {
  afterEach(() => {
    revealCameBack();
    vi.unstubAllGlobals();
  });

  it("a link: the bars are named (they stay on screen) and the note tells the new page", () => {
    const p = fakePage({ path: "/gallery", bars: true });
    const skip = leave("https://bakedbylinda.co.uk/bespoke");
    expect(skip).not.toHaveBeenCalled();
    expect(p.note()).toMatchObject({
      v: 1,
      kind: "rise",
      to: "/bespoke",
      cookie: true,
      order: true,
    });
    expect(Math.abs(p.note()!.t - Date.now())).toBeLessThan(1000);
    expect(p.cookie!.style.viewTransitionName).toBe("bbl-cookie-bar");
    expect(p.order!.style.viewTransitionName).toBe("bbl-my-order");
  });

  it("back from the browser's memory (Back): nothing stays named", () => {
    const p = fakePage({ path: "/gallery", bars: true });
    leave("https://bakedbylinda.co.uk/bespoke");
    revealCameBack();
    expect(p.cookie!.style.viewTransitionName).toBe("");
    expect(p.order!.style.viewTransitionName).toBe("");
  });

  it("reduced motion, another site, Back or Forward: the browser's transition is skipped, no note", () => {
    for (const [o, url, type] of [
      [{ reduced: true }, "https://bakedbylinda.co.uk/bespoke", "push"],
      [{}, "https://example.com/", "push"],
      [{}, "https://bakedbylinda.co.uk/bespoke", "traverse"],
    ] as const) {
      const p = fakePage({ path: "/gallery", ...o });
      p.store.set(REVEAL_NOTE, "an old note");
      expect(leave(url, type)).toHaveBeenCalledOnce();
      expect(p.note()).toBeNull();
      vi.unstubAllGlobals();
    }
  });

  it("a browser without these transitions: nothing named, no note (an old one is dropped)", () => {
    const p = fakePage({ path: "/gallery", bars: true });
    p.store.set(REVEAL_NOTE, "an old note");
    leave("https://bakedbylinda.co.uk/bespoke", "push", false);
    expect(p.note()).toBeNull();
    expect(p.cookie!.style.viewTransitionName).toBe("");
  });

  it("the note cannot be kept: skipped (the new page could not tell the kind)", () => {
    fakePage({ path: "/gallery", storage: "refuses" });
    expect(leave("https://bakedbylinda.co.uk/bespoke")).toHaveBeenCalledOnce();
  });

  it("the menu open: its kind, its parts and tracks; the bars stay unnamed (the menu covers them)", () => {
    const p = fakePage({ path: "/gallery", bars: true });
    const circle = new FakeElement();
    const tracks = [
      {
        pseudo: "::view-transition-old(bbl-menu-circle)",
        keyframes: [],
        duration: 620,
      },
    ];
    const off = provideReveal(() => ({
      kind: "menu",
      names: [[circle as unknown as Element, "bbl-menu-circle"]],
      tracks,
    }));
    const broken = provideReveal(() => {
      throw new Error("a motion that adds nothing");
    });
    try {
      expect(
        leave("https://bakedbylinda.co.uk/bespoke"),
      ).not.toHaveBeenCalled();
      expect(p.note()).toMatchObject({ kind: "menu", tracks });
      expect(circle.style.viewTransitionName).toBe("bbl-menu-circle");
      expect(p.cookie!.style.viewTransitionName).toBe("");
    } finally {
      off();
      broken();
    }
  });
});

describe("a page that loads whole: the bars it showed are shown at once on the new page", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("once, for the first one shown after the page loaded", () => {
    const p = fakePage({ path: "/bespoke" });
    p.attrs.add("data-steady-cookie");
    expect(takeSteady("cookie")).toBe(true);
    expect(takeSteady("cookie")).toBe(false);
    expect(takeSteady("order")).toBe(false);
  });

  it("on the server: never", () => {
    expect(takeSteady("order")).toBe(false);
  });
});
