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
 * there is none yet), the current one its name in bold, the ones ahead their names in grey.
 */
export function stepperItems(
  step: FlowStep,
  answers: readonly (string | null | undefined)[],
): StepperItem[] {
  return STEP_NAMES.map((name, i) => {
    const n = i + 1;
    if (n < step) return { n, state: "done", text: answers[i] || name };
    if (n === step) return { n, state: "now", text: name };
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
