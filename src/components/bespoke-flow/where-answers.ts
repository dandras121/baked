import { inDistricts } from "@/lib/handover";
import { formatPrice } from "@/lib/money";

/** Step 5, “Where & how much?” (Figma 1892:14603, its popup 1892:14732, note 1892:14741). */
export const BUDGET_MAX = 100000; // £1,000, in pence
export const BUDGET_STEP = 5000; // £50 a step, ← → on the keyboard too
export const PLACE_MAX = 200; // as the old form's venue (§7.1 LIMITS.venueMax)

export type Handover = "bring" | "collect";
export type Where = {
  handover: Handover | null;
  /** Where to bring it: a venue, a town or a postcode, in the customer's words. */
  place: string;
  /** Pence; null till the slider is first moved (it then goes as “Not answered”). */
  budget: number | null;
};
export const EMPTY_WHERE: Where = { handover: null, place: "", budget: null };

/** Step 5 is answered when it is collection, or bringing it with a place (answer 4A); the budget may stay open. */
export const whereAnswered = (w: Where) =>
  w.handover === "collect" || (w.handover === "bring" && !!w.place.trim());

/** The postcode district in what was typed (“EH30” from “Hopetoun House, EH30 9SL”), the last one given. */
export function districtIn(text: string): string | null {
  const all = [
    ...text
      .toUpperCase()
      .matchAll(
        /(?:^|[^A-Z0-9])([A-Z]{1,2}\d{1,2}[A-Z]?)(?:\s*\d[A-Z]{2})?(?![A-Z0-9])/g,
      ),
  ];
  return all.at(-1)?.[1] ?? null;
}

/**
 * The live line under the place (note: “élő ellenőrzés a Settings szállítási körzeteivel”): inside or outside the
 * delivery districts, never a block — it can be sent from further away.
 */
export function placeCheck(
  text: string,
  districts: string,
  chargePence: number,
): { district: string; inside: boolean; line: string } | null {
  const district = districtIn(text);
  if (!district) return null;
  const inside = inDistricts(district, districts);
  return {
    district,
    inside,
    line: inside
      ? `${district} — inside my ${chargePence === 0 ? "free " : ""}delivery area`
      : `${district} — outside my delivery area`,
  };
}

/** The line under “To ???.”: “free delivery around Edinburgh & the Lothians” (Settings). */
export const deliveryLine = (area: string, chargePence: number) =>
  chargePence === 0
    ? `free delivery around ${area}`
    : `delivery around ${area}: ${formatPrice(chargePence)}`;

/** The line under the budget: the calm one, or a playful one under the bespoke minimum (never a block). */
export function budgetLine(budget: number | null, minimumPence: number) {
  if (budget !== null && budget < minimumPence)
    return `ooh, a cosy budget! My cakes usually start at ${formatPrice(minimumPence)} — tell me what you have in mind.`;
  return "just a guide — I’ll tell you honestly what’s possible";
}

/** Step 5's answer on the indicator: “To EH30 · £250”, “Collect · £250”, “To Hopetoun House…”. */
export function whereAnswer(w: Where): string {
  const money = w.budget === null ? "" : ` · ${formatPrice(w.budget)}`;
  if (w.handover === "collect") return `Collect${money}`;
  const district = districtIn(w.place);
  const place = district ?? w.place.trim();
  const short = place.length > 16 ? `${place.slice(0, 15).trimEnd()}…` : place;
  return `To ${short}${money}`;
}
