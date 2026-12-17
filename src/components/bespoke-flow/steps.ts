/**
 * The new bespoke enquiry (Bohoka 2026-12-16: „Teljesen újraépítjük az inquiry oldalt”; desktop first, Figma section
 * 1889:14538 and frames 1867:14445 …): “Let's get started” (no indicator), then seven steps, then Done!. Pure, so the
 * order and the indicator's states are tested on their own (steps.test.ts).
 */

/** The seven steps' names on the indicator, in order (1889:14538). Steps 5–7 are still provisional in Figma. */
export const STEP_NAMES = [
  "Occasion",
  "When & how many",
  "Your idea",
  "Taste",
  "Where & budget",
  "About you",
  "Your cake",
] as const;

/** 0: Let's get started · 1–7: the steps · 8: Done! */
export type FlowStep = number;
export const INTRO = 0;
export const DONE = STEP_NAMES.length + 1;

export type StepperItem =
  | { n: number; state: "done"; text: string }
  | { n: number; state: "now"; text: string }
  | { n: number; state: "todo"; text: string };

/**
 * The indicator for `step` (1–7): a step behind shows the customer's own answer (`answers[n - 1]`; its name while
 * there is none yet), the current one its name in bold, the ones ahead their names in grey — or their answers, once
 * given (back on a step from the summary).
 */
export function stepperItems(
  step: FlowStep,
  answers: readonly (string | null | undefined)[],
): StepperItem[] {
  return STEP_NAMES.map((name, i) => {
    const n = i + 1;
    if (n < step) return { n, state: "done", text: answers[i] || name };
    if (n === step) return { n, state: "now", text: name };
    // Back on a step from the summary (B8a): the ones answered after it keep their answers.
    const kept = answers[i];
    if (kept) return { n, state: "done", text: kept };
    return { n, state: "todo", text: name };
  });
}

/**
 * The six pictures on “Let's get started” (1867:14445), in the order they pop in (Bohoka 2026-12-16: „a bal
 * felsőtől lefelé a bal alsóig, aztán a jobb alsótól felfelé a jobb felsőig … mint egy körkörös mozdulat”). The page
 * fills the screen with the words in its middle (Bohoka 2026-12-17: „mindig középre igazítva … nagyobbak a képek …
 * töltsük ki az oldalt”), so each picture is placed in the room beside the words: `side` 0 left, 1 right; `across`
 * from the screen's edge (0) to the words (1); `down` the screen (0–1); its side in design pixels as drawn (shown
 * 1.2 ×, 1.5 × on the tablet: flow.module.css) and its tilt in CSS degrees (clockwise). Worked out from the drawing's places, then moved
 * the least that keeps every one clear of the others, the words and the screen's edges from 1024 to 3440 px wide.
 */
export const INTRO_TILES = [
  { side: 0, across: 0.68, down: 0.13, size: 119, tilt: 16.1 }, // top left
  { side: 0, across: 0.43, down: 0.48, size: 230, tilt: -7.7 }, // left
  { side: 0, across: 0.63, down: 0.85, size: 168, tilt: 4.3 }, // bottom left
  { side: 1, across: 0.7, down: 0.8, size: 204, tilt: -11.4 }, // bottom right
  { side: 1, across: 0.26, down: 0.49, size: 152, tilt: 26 }, // right
  { side: 1, across: 0.6, down: 0.19, size: 171, tilt: -21.5 }, // top right
] as const;

/**
 * The same six on the upright tablet (1904:15226), in the same round order: three in the room over the words, three
 * under them — down the left, along the foot, up the right and back along the top. `edge` 0 over, 1 under; `across`
 * the screen (0–1); `out` from the screen's edge (0) to the words (1).
 */
export const INTRO_TILES_TABLET = [
  { edge: 0, across: 0.16, out: 0.53, size: 149, tilt: -31.27 }, // top left
  { edge: 1, across: 0.16, out: 0.54, size: 167.4, tilt: 16.75 }, // bottom left
  { edge: 1, across: 0.49, out: 0.42, size: 138.3, tilt: 5.17 }, // bottom middle
  { edge: 1, across: 0.84, out: 0.55, size: 151.6, tilt: -20.5 }, // bottom right
  { edge: 0, across: 0.84, out: 0.55, size: 118.9, tilt: 16.1 }, // top right
  { edge: 0, across: 0.51, out: 0.445, size: 154.2, tilt: -7.69 }, // top middle
] as const;

/**
 * On the phone (1911:14767) four of them, two over the words and two under, in the same round order (the left and
 * right ones of the six stay off): `edge` 0 from the top, 1 from the foot; `out` how far in from it to the
 * picture's middle and `size`, in design px as drawn; `across` the screen (0–1); `tilt` in CSS degrees.
 */
export const INTRO_TILES_PHONE = [
  { edge: 0, across: 0.169, out: 147, size: 110, tilt: 16 }, // top left
  null,
  { edge: 1, across: 0.204, out: 133.2, size: 124, tilt: -8 }, // bottom left
  { edge: 1, across: 0.788, out: 115.1, size: 150, tilt: 14 }, // bottom right
  null,
  { edge: 0, across: 0.815, out: 158.6, size: 118, tilt: -20 }, // top right
] as const;

/** Each picture's pop (ms) and the gap between two starting (ms): one round motion, all over within 1 s. */
export const TILE_POP_MS = 460;
export const TILE_STAGGER_MS = 95;

/** When picture `i` sets off (ms after the first). */
export function tileDelay(i: number) {
  return i * TILE_STAGGER_MS;
}

/** The whole round of pops (ms). */
export function tilesTotalMs(count = INTRO_TILES.length) {
  return tileDelay(count - 1) + TILE_POP_MS;
}

/**
 * The four occasions (1867:14474). Each card has the same type and place for its name as “For adults” (Bohoka
 * 2026-12-16); `answer` is what the indicator then shows (“Something else” → “Just because ✦”, answer 3A).
 */
export const OCCASIONS = [
  { id: "wedding", label: "Wedding", answer: "Wedding" },
  { id: "kids", label: "Kid’s party", answer: "Kid’s party" },
  { id: "adults", label: "For adults", answer: "For adults" },
  { id: "else", label: "Something else...", answer: "Just because ✦" },
] as const;
export type OccasionId = (typeof OCCASIONS)[number]["id"];

/**
 * The Kid's party colours, letter by letter, as drawn; the four lightest a touch darker so each meets 3:1 on white
 * as large text (tokens.css, SITE-FLOWS §10.13).
 */
export const PARTY_COLOURS = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(
  (n) => `var(--colour-party-${n})`,
);

/** The colour of each letter of `text` in party colours: a space has none, an apostrophe its letter's (as drawn). */
export function partyColours(text: string): (string | null)[] {
  let k = -1;
  return [...text].map((ch) => {
    if (ch === " ") return null;
    if (ch !== "’" || k < 0) k += 1;
    return PARTY_COLOURS[k % PARTY_COLOURS.length];
  });
}
