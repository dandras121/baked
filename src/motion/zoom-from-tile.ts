// The gallery tile turns into the lightbox photo (ANIM-14; Bohoka 2026-12-11: „a kiskép alakuljon át a nagyképpé”,
// the same motion as the cake card into the cake page, card-to-page.ts). The lightbox photo starts as exactly the
// part of it the tile shows — scaled down onto the tile, cropped to the tile's square (the tile fills its square,
// the lightbox shows the whole photo) and its corners — and opens out into its place. transform and clip-path only.

export type Box = { left: number; top: number; width: number; height: number };
/** Corner radii: top left, top right, bottom right, bottom left. */
export type Radii = [number, number, number, number];

/** "40% 30%" → [0.4, 0.3]; anything else: the centre. */
export function focusOf(objectPosition: string | undefined): [number, number] {
  const m = objectPosition?.match(/(-?[\d.]+)%\s+(-?[\d.]+)%/);
  return m ? [Number(m[1]) / 100, Number(m[2]) / 100] : [0.5, 0.5];
}

/**
 * Where the lightbox photo starts. Pure. `photo` is the lightbox photo box as laid out (no transform), `size` its
 * side (a square that shows the whole photo), `natural` the photo's own size (null: unknown, taken as square),
 * `focus` the tile's object-position (0–1), `tile` the tile's square on screen and `radii` its corners.
 */
export function tileStart(
  tile: Box,
  photo: { left: number; top: number },
  size: number,
  natural: { width: number; height: number } | null,
  focus: [number, number],
  radii: Radii,
) {
  const w = natural?.width || 1;
  const h = natural?.height || 1;
  // The square the tile shows, inside the whole photo as the lightbox draws it (contain): its side and corner.
  const c = (size * Math.min(w, h)) / Math.max(w, h);
  const left = w > h ? (size - c) * focus[0] : (size - c) / 2;
  const top = h > w ? (size - c) * focus[1] : (size - c) / 2;
  const s = tile.width / c;
  const r = radii.map((v) => `${(v / s).toFixed(2)}px`).join(" ");
  const f = (n: number) => n.toFixed(2);
  return {
    transform: `translate(${f(tile.left - photo.left - s * left)}px, ${f(tile.top - photo.top - s * top)}px) scale(${s.toFixed(4)})`,
    clipPath: `inset(${f(top)}px ${f(size - left - c)}px ${f(size - top - c)}px ${f(left)}px round ${r})`,
  };
}

/**
 * Where a lightbox photo that fills its square (object-fit: cover, the cake page's square photos; Bohoka 2026-12-16:
 * no white beside them) starts. Pure. The square is scaled until it covers the frame on the page (a square on the
 * tablet and desktop, taller than wide on a phone) and cropped to it, the crop placed by the focal point as the
 * page's photo is.
 */
export function coverStart(
  tile: Box,
  photo: { left: number; top: number },
  size: number,
  focus: [number, number],
  radii: Radii,
) {
  const s = Math.max(tile.width, tile.height) / size;
  const cw = tile.width / s;
  const ch = tile.height / s;
  const left = (size - cw) * focus[0];
  const top = (size - ch) * focus[1];
  const r = radii.map((v) => `${(v / s).toFixed(2)}px`).join(" ");
  const f = (n: number) => n.toFixed(2);
  return {
    transform: `translate(${f(tile.left - photo.left - s * left)}px, ${f(tile.top - photo.top - s * top)}px) scale(${s.toFixed(4)})`,
    clipPath: `inset(${f(top)}px ${f(size - left - cw)}px ${f(size - top - ch)}px ${f(left)}px round ${r})`,
  };
}

/** The tile's own measures, read from the page: its square, its corners, the photo's size and focal point. */
export function readTile(frame: HTMLElement) {
  const r = frame.getBoundingClientRect();
  const cs = getComputedStyle(frame);
  const px = (v: string) => parseFloat(v) || 0;
  const img = frame.querySelector("img");
  return {
    box: { left: r.left, top: r.top, width: r.width, height: r.height },
    radii: [
      px(cs.borderTopLeftRadius),
      px(cs.borderTopRightRadius),
      px(cs.borderBottomRightRadius),
      px(cs.borderBottomLeftRadius),
    ] as Radii,
    natural:
      img && img.naturalWidth
        ? { width: img.naturalWidth, height: img.naturalHeight }
        : null,
    focus: focusOf(img?.style.objectPosition),
  };
}
