// The site's own design pictures on the public pages (the brand marks, the glow and Home's West Lothian photo), at addresses that
// change with their content (under /_next/static), so a browser keeps them for good (Next.js: public,
// max-age=31536000, immutable). From /public (max-age=0) WebKit — every iPhone and iPad browser — asked the server
// about such a picture again each time a page put it on screen anew after the first load, and drew nothing there till
// the server had answered: in the old page's copy at a page change the footer's wordmark and mascot blinked (Bohoka's
// iPad video 2026-12-16; copy.ts), and a new page's pictures came late. The files stay in /public too: the admin,
// the e-mails and the app icons use them there.
import logoMark from "../../public/brand/logo-mark.svg";
import logoMarkTickPeek from "../../public/brand/logo-mark-tick-peek.svg";
import logoMarkXPeek from "../../public/brand/logo-mark-x-peek.svg";
import wordmark from "../../public/brand/wordmark.svg";
import glow1100 from "../../public/home/glow-1100.webp";
import glow400 from "../../public/home/glow-400.webp";
import glow770 from "../../public/home/glow-770.webp";
import glow1540 from "../../public/home/glow.webp";
import westLothian400 from "../../public/home/west-lothian-400.webp";
import westLothian800 from "../../public/home/west-lothian.webp";

type Picture = { src: string };
const srcSet = (widths: [Picture, number][]) =>
  widths.map(([p, w]) => `${p.src} ${w}w`).join(", ");

/** The emblem: the header's (ANIM-04), the footer's mascot and the order greeting's. */
export const LOGO_MARK: string = (logoMark as Picture).src;
/** The mascot with ticks for eyes, drawn to peek head-down from a corner at rotate(-150deg) (“Added to your order”). */
export const LOGO_MARK_TICK_PEEK: string = (logoMarkTickPeek as Picture).src;
/** The same, with crosses for eyes (“Your order is full”: nothing was added). */
export const LOGO_MARK_X_PEEK: string = (logoMarkXPeek as Picture).src;
/** “Baked by Linda”: the header's and the footer's. */
export const WORDMARK: string = (wordmark as Picture).src;

/** The soft pink glow behind Home's and the catalogue's headings, in four widths (10.5: a phone takes 400 or 770). */
export const GLOW = {
  src: glow1540.src,
  srcSet: srcSet([
    [glow400, 400],
    [glow770, 770],
    [glow1100, 1100],
    [glow1540, 1540],
  ]),
};

/** Home's West Lothian photo. */
export const WEST_LOTHIAN = {
  src: westLothian800.src,
  srcSet: srcSet([
    [westLothian400, 400],
    [westLothian800, 800],
  ]),
};
