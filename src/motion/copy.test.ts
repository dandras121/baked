import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyOf, whenPicturesIn } from "./copy";

/** A stand-in for the browser's elements: attributes, children, a picture's `complete`, and cloneNode. */
class FakeElement {
  attrs: Map<string, string>;
  constructor(
    public localName: string,
    attrs: Record<string, string> = {},
    public children: FakeElement[] = [],
    public complete = true,
  ) {
    this.attrs = new Map(Object.entries(attrs));
  }
  getAttribute(name: string) {
    return this.attrs.get(name) ?? null;
  }
  setAttribute(name: string, value: string) {
    this.attrs.set(name, value);
  }
  removeAttribute(name: string) {
    this.attrs.delete(name);
  }
  querySelectorAll(tag: string): FakeElement[] {
    return this.children.flatMap((c) => [
      ...(c.localName === tag ? [c] : []),
      ...c.querySelectorAll(tag),
    ]);
  }
  /** A copy, with the attributes as they are at the moment of the copy. */
  cloneNode(deep = false): FakeElement {
    return new FakeElement(
      this.localName,
      Object.fromEntries(this.attrs),
      deep ? this.children.map((c) => c.cloneNode(true)) : [],
      this.complete,
    );
  }
}

const asElement = (e: FakeElement) => e as unknown as Element;
const asFake = (e: Element) => e as unknown as FakeElement;

/** The footer of every page: the wordmark and the mascot (next/image: lazy, async), drawn. */
function footer() {
  const wordmark = new FakeElement("img", {
    src: "/brand/wordmark.svg",
    loading: "lazy",
    decoding: "async",
  });
  const mascot = new FakeElement("img", { src: "/brand/logo-mark.svg" });
  const coming = new FakeElement(
    "img",
    { src: "/photo.jpg", loading: "lazy" },
    [],
    false,
  );
  const eager = new FakeElement("img", { src: "/hero.jpg", loading: "eager" });
  const page = new FakeElement("div", {}, [
    new FakeElement("a", {}, [wordmark]),
    mascot,
    new FakeElement("section", {}, [coming, eager]),
  ]);
  return { page, wordmark, mascot, coming, eager };
}

describe("a copy of what is on screen shows its pictures from its first frame (copyOf, Bohoka's iPad video 2026-12-16)", () => {
  it("copies each picture already in as eager (WebKit then hands it the image it holds); a picture still on its way stays lazy", () => {
    const { page } = footer();
    const copy = asFake(copyOf(asElement(page)));
    const [wordmark, mascot, coming, eager] = copy.querySelectorAll("img");
    expect(wordmark.getAttribute("loading")).toBe("eager");
    expect(mascot.getAttribute("loading")).toBe("eager");
    expect(coming.getAttribute("loading")).toBe("lazy");
    expect(eager.getAttribute("loading")).toBe("eager");
  });

  it("sets the page's own pictures back at once, as they were (nothing on screen changes)", () => {
    const { page, wordmark, mascot, coming, eager } = footer();
    copyOf(asElement(page));
    expect(wordmark.getAttribute("loading")).toBe("lazy");
    expect(mascot.getAttribute("loading")).toBeNull();
    expect(coming.getAttribute("loading")).toBe("lazy");
    expect(eager.getAttribute("loading")).toBe("eager");
    expect(wordmark.getAttribute("decoding")).toBe("async");
  });

  it("draws the copy's pictures as they are (decoding sync)", () => {
    const { page } = footer();
    const copy = asFake(copyOf(asElement(page)));
    for (const img of copy.querySelectorAll("img"))
      expect(img.getAttribute("decoding")).toBe("sync");
  });

  it("copies a picture alone too (the card's flying picture), without what it holds", () => {
    const { wordmark } = footer();
    wordmark.children.push(new FakeElement("img"));
    const copy = asFake(copyOf(asElement(wordmark), false));
    expect(copy.localName).toBe("img");
    expect(copy.getAttribute("loading")).toBe("eager");
    expect(copy.getAttribute("decoding")).toBe("sync");
    expect(copy.children).toEqual([]);
    expect(wordmark.getAttribute("loading")).toBe("lazy");
  });

  it("sets the pictures back even when the copy fails", () => {
    const { page, wordmark, mascot } = footer();
    page.cloneNode = () => {
      throw new Error("no copy");
    };
    expect(() => copyOf(asElement(page))).toThrow("no copy");
    expect(wordmark.getAttribute("loading")).toBe("lazy");
    expect(mascot.getAttribute("loading")).toBeNull();
  });
});

/** A picture whose `decode` ends when the test says: `in()` (drawable), `fail()` (cannot be), or never. */
function picture() {
  let done: () => void = () => {};
  let failed: (e: Error) => void = () => {};
  const p = new Promise<void>((resolve, reject) => {
    done = resolve;
    failed = reject;
  });
  return {
    img: { decode: () => p } as unknown as HTMLImageElement,
    in: () => done(),
    fail: () => failed(new Error("EncodingError")),
  };
}

describe("the old page's copy is seen once the pictures it shows are in (whenPicturesIn)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("goes on once every picture can be drawn, not before", async () => {
    const a = picture();
    const b = picture();
    const fn = vi.fn();
    whenPicturesIn([a.img, b.img], fn, 250);
    a.in();
    await vi.advanceTimersByTimeAsync(80);
    expect(fn).not.toHaveBeenCalled();
    b.in();
    await vi.advanceTimersByTimeAsync(0);
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(500); // and once only
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("goes on after 250 ms at the most, should a picture never come", async () => {
    const a = picture();
    const fn = vi.fn();
    whenPicturesIn([a.img], fn, 250);
    await vi.advanceTimersByTimeAsync(249);
    expect(fn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(fn).toHaveBeenCalledTimes(1);
    a.in();
    await vi.advanceTimersByTimeAsync(0);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("counts a picture that cannot be drawn as done (it is not waited for to the end)", async () => {
    const a = picture();
    const fn = vi.fn();
    whenPicturesIn([a.img], fn, 250);
    a.fail();
    await vi.advanceTimersByTimeAsync(0);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("does nothing once stopped (the page change was let go meanwhile)", async () => {
    const a = picture();
    const fn = vi.fn();
    const stop = whenPicturesIn([a.img], fn, 250);
    stop();
    a.in();
    await vi.advanceTimersByTimeAsync(1000);
    expect(fn).not.toHaveBeenCalled();
  });
});
