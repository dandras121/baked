/** The pictures of `node`: itself when it is one, and every one in it when `deep`. */
function picturesOf(node: Element, deep: boolean): HTMLImageElement[] {
  return [
    ...(node.localName === "img" ? [node as HTMLImageElement] : []),
    ...(deep ? node.querySelectorAll("img") : []),
  ];
}

/**
 * A copy of what is on screen — `node`, with all it holds when `deep` — whose pictures show from its first frame: the
 * old page's copy at a page change (page-entrance.ts), the card's flying picture (card-to-page.ts), the leaving
 * photo and cards (lightbox.tsx, use-result-motion.ts), the checkout step (step-motion.tsx).
 *
 * WebKit (the engine of every iPhone and iPad browser) hands a copied picture the image it already holds only when the
 * picture is eager as it is copied, and only when the server lets it keep that image without asking again. A copy of
 * a lazy one (next/image's default) was blank for a few frames while it was looked up again, and one whose server
 * says to ask each time (max-age=0, as for anything under /public) was blank till the server had answered: at every
 * page change the footer's wordmark and mascot blinked in the old page's copy (Bohoka's iPad video 2026-12-16; found
 * in WebKit). So each picture already in (`complete`) is made eager for that moment only, and set back right after:
 * nothing changes on screen, and a picture still on its way is not asked for sooner. The site's own pictures have
 * addresses kept for good (design-images.ts), and the old page's copy is seen only once the pictures it shows are in
 * (whenPicturesIn, page-entrance.ts hold). The copy's pictures are drawn as they are (`decoding="sync"`), never left
 * out of a frame.
 */
export function copyOf<T extends Element>(node: T, deep = true): T {
  const pictures = picturesOf(node, deep).filter(
    (img) => img.complete && img.getAttribute("loading") !== "eager",
  );
  const was = pictures.map((img) => img.getAttribute("loading"));
  pictures.forEach((img) => img.setAttribute("loading", "eager"));
  let copy: T;
  try {
    copy = node.cloneNode(deep) as T;
  } finally {
    pictures.forEach((img, i) => {
      const value = was[i];
      if (value === null) img.removeAttribute("loading");
      else img.setAttribute("loading", value);
    });
  }
  for (const img of picturesOf(copy, deep))
    img.setAttribute("decoding", "sync");
  return copy;
}

/**
 * Runs `fn` once every one of `pictures` can be drawn (decoded; one that cannot be counts as done), or `ms` from now at
 * the most. Returns a cancel.
 */
export function whenPicturesIn(
  pictures: readonly HTMLImageElement[],
  fn: () => void,
  ms: number,
): () => void {
  let over = false;
  const go = () => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    fn();
  };
  const timer = setTimeout(go, ms);
  void Promise.all(pictures.map((img) => img.decode().catch(() => {}))).then(
    go,
  );
  return () => {
    over = true;
    clearTimeout(timer);
  };
}
