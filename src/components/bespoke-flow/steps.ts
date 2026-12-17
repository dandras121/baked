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
 * The six pictures on “Let's get started” (1867:14445): centre (x, y) on the 1280 × 764 frame, side, and tilt in CSS
 * degrees (clockwise; Figma's rotation turned round). Listed in the order they pop in (Bohoka 2026-12-16: „a bal
 * felsőtől lefelé a bal alsóig, aztán a jobb alsótól felfelé a jobb felsőig … mint egy körkörös mozdulat”).
 */
export const INTRO_TILES = [
  { x: 270.6, y: 124.6, size: 119, tilt: 16.1 }, // top left
  { x: 176.2, y: 362.2, size: 230, tilt: -7.7 }, // left
  { x: 253.3, y: 624.3, size: 168, tilt: 4.3 }, // bottom left
  { x: 976.1, y: 632.1, size: 204, tilt: -11.4 }, // bottom right
  { x: 1156.4, y: 417.4, size: 152, tilt: 26 }, // right
  { x: 1039.7, y: 156.7, size: 171, tilt: -21.5 }, // top right
] as const;

/**
 * The same six on the upright tablet (1904:15226, 834 × 1194), in the same round order: three over the words, three
 * under them — down the left, along the foot, up the right and back along the top.
 */
export const INTRO_TILES_TABLET = [
  { x: 110.4, y: 309.4, size: 149, tilt: -31.27 }, // top left
  { x: 114.3, y: 1040.3, size: 167.4, tilt: 16.75 }, // bottom left
  { x: 402.2, y: 1105.2, size: 138.3, tilt: 5.17 }, // bottom middle
  { x: 706.6, y: 1018.6, size: 151.6, tilt: -20.5 }, // bottom right
  { x: 702.6, y: 299.6, size: 118.9, tilt: 16.1 }, // top right
  { x: 401.7, y: 267.7, size: 154.2, tilt: -7.69 }, // top middle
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
