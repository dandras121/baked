import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DRAWN_FRAMES,
  GLIDE_MS,
  STALL_MS,
  fetchAhead,
  focusInPlace,
  glideStep,
  makeRoom,
  setPageRouter,
} from "./page-change";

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

describe("the old page's copy is surely drawn before the page moves under it (whenDrawn)", () => {
  it("two frames: drawn in the first, sent before anything asked for in the second", () => {
    expect(DRAWN_FRAMES).toBe(2);
  });
});

describe("a glide to the top on an iPhone or iPad (glideStep)", () => {
  const step = (p: Partial<Parameters<typeof glideStep>[0]>) =>
    glideStep({ steady: 0, fingers: 0, sinceFree: 0, sinceMoved: 0, ...p });

  it("is there once the page reads so two frames running", () => {
    expect(step({ steady: 2 })).toBe("there");
    expect(step({ steady: 1 })).toBe("on");
    expect(step({ steady: 2, fingers: 1, sinceFree: 5000 })).toBe("there");
  });

  it("goes on while Safari glides it", () => {
    expect(step({ sinceFree: 300, sinceMoved: 10 })).toBe("on");
    expect(step({ sinceFree: 1999, sinceMoved: 149 })).toBe("on");
  });

  it("glides on once it has stood still 150 ms short of the top with no finger on the screen", () => {
    expect(STALL_MS).toBe(150);
    expect(step({ sinceFree: 400, sinceMoved: 150 })).toBe("again");
    expect(step({ sinceFree: 400, sinceMoved: 149 })).toBe("on");
  });

  it("leaves the page to a finger on the screen, however long, and never jumps under it", () => {
    expect(step({ fingers: 1, sinceFree: 9000, sinceMoved: 9000 })).toBe("on");
    expect(step({ fingers: 2, sinceFree: 2500, sinceMoved: 400 })).toBe("on");
  });

  it("jumps 2 s after it set off or the last finger came off, should it still not be there", () => {
    expect(GLIDE_MS).toBe(2000);
    expect(step({ sinceFree: 2000, sinceMoved: 2000 })).toBe("jump");
    expect(step({ sinceFree: 2000, sinceMoved: 10 })).toBe("jump");
    expect(step({ sinceFree: 1999, sinceMoved: 1999 })).toBe("again");
  });
});

describe("the page keeps its length while it glides with the new page in (makeRoom)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("room for the whole page as long as it is now, whole pixels; let go after", () => {
    const props = new Map<string, string>();
    const page = {
      style: {
        setProperty: (k: string, v: string) => props.set(k, v),
        removeProperty: (k: string) => props.delete(k),
      },
    } as unknown as HTMLElement;
    vi.stubGlobal("document", { documentElement: { scrollHeight: 3120.4 } });
    const release = makeRoom(page);
    expect(props.get("--glide-room")).toBe("3121px");
    release();
    expect(props.has("--glide-room")).toBe(false);
  });
});

describe("nothing the new page focuses scrolls the page while a page change is on its way (focusInPlace)", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** A stand-in for the browser's elements: notes the options each focus is given. */
  function elements() {
    const given: (FocusOptions | undefined)[] = [];
    class FakeElement {
      focus(options?: FocusOptions) {
        given.push(options);
      }
    }
    vi.stubGlobal("HTMLElement", FakeElement);
    return { given, el: new FakeElement() as unknown as HTMLElement };
  }

  it("takes the focus where it is, without scrolling, keeping the other options; as usual once released", () => {
    const { given, el } = elements();
    const release = focusInPlace();
    el.focus();
    el.focus({ focusVisible: true } as FocusOptions);
    release();
    el.focus();
    expect(given).toEqual([
      { preventScroll: true },
      { focusVisible: true, preventScroll: true },
      undefined,
    ]);
  });

  it("holds till the last hold is released, each released once", () => {
    const { given, el } = elements();
    const first = focusInPlace();
    const second = focusInPlace();
    first();
    first(); // (a second release of the same hold changes nothing)
    el.focus();
    second();
    el.focus();
    expect(given).toEqual([{ preventScroll: true }, undefined]);
  });
});
