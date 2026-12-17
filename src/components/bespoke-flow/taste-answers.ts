import { shorten } from "./idea-answer";

/**
 * Step 4, the taste (Figma 1890:14538 and its popups). The sponge and filling lists are a proposal from the design
 * (note 1890:14716): Linda approves them, and they become editable in the admin later.
 */
export const SURPRISE = "Surprise me";
export const NOT_SURE = "Not sure yet";
export const NOTHING = "Nothing";

export const SPONGES = [
  "Vanilla",
  "Chocolate",
  "Lemon",
  "Red velvet",
  "Carrot & spice",
  SURPRISE,
  NOT_SURE,
] as const;
export const FILLINGS = [
  "Vanilla buttercream",
  "Chocolate ganache",
  "Salted caramel",
  "Raspberry & cream",
  "Lemon curd",
  SURPRISE,
  NOT_SURE,
] as const;
export const AVOID = [
  NOTHING,
  "Nuts",
  "Gluten",
  "Dairy",
  "Eggs",
  "Vegan",
  "Something else",
] as const;

export type Taste = {
  sponge: string | null;
  filling: string | null;
  /** Empty = not answered yet; [“Nothing”] = nothing to avoid. */
  avoid: string[];
  /** Linda may use the avoid answer to make the cake safely (Decided D16): needed unless it is “Nothing”. */
  consent: boolean;
  notes: string;
};
export type TasteBlank = "sponge" | "filling" | "avoid";
export const NOTES_MAX = 1000; // as “Anything else” on the old form (§7.1)

export const EMPTY_TASTE: Taste = {
  sponge: null,
  filling: null,
  avoid: [],
  consent: false,
  notes: "",
};

/** The first blank still without an answer (“Not sure yet” and “Nothing” are answers, answer 4A). */
export function nextTasteBlank(t: Taste): TasteBlank | null {
  if (!t.sponge) return "sponge";
  if (!t.filling) return "filling";
  if (!t.avoid.length) return "avoid";
  return null;
}

/** Avoid pills: “Nothing” clears the others; any other clears “Nothing” (as the old form's dietary pills). */
export function toggleAvoid(current: string[], pill: string): string[] {
  if (current.includes(pill)) return current.filter((p) => p !== pill);
  if (pill === NOTHING) return [NOTHING];
  return [...current.filter((p) => p !== NOTHING), pill];
}

export const avoidNeedsConsent = (avoid: string[]) =>
  avoid.some((p) => p !== NOTHING);

/**
 * A sponge or filling as it is written into the sentence: lower case; “Surprise me” is “Linda’s choice of” (note
 * 1890:14716); “Not sure yet” leaves the question marks (null).
 */
export function flavourWords(answer: string): string | null {
  if (answer === NOT_SURE) return null;
  if (answer === SURPRISE) return "Linda’s choice of";
  return answer.toLowerCase();
}

/** What to avoid, as written into the sentence: “nothing”, “nuts”, “nuts & dairy”, “3 things”. */
export function avoidWords(avoid: string[]): string {
  const words = avoid.map((a) =>
    a === "Vegan" ? "animal products" : a.toLowerCase(),
  );
  if (words.length <= 2) return words.join(" & ");
  return `${words.length} things`;
}

/** Step 4's answer on the indicator: “Vanilla · Salted caramel”, cut at a word after 28 characters. */
export function tasteAnswer(t: Taste): string {
  const word = (a: string | null) =>
    a === SURPRISE ? "Linda’s choice" : a === NOT_SURE ? "Not sure" : a;
  return shorten(`${word(t.sponge)} · ${word(t.filling)}`, 28);
}

/** The kitchen line under the avoid answers, from Settings → the kitchen also handles (rule 11, never typed in). */
export function kitchenLine(handles: string[]): string {
  if (!handles.length)
    return "Tell me in your notes how strict it needs to be.";
  const list =
    handles.length === 1
      ? handles[0]
      : `${handles.slice(0, -1).join(", ")} and ${handles.at(-1)}`;
  return `My kitchen also handles ${list} — tell me in your notes how strict it needs to be.`;
}
