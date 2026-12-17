// The new bespoke enquiry's answers (Bohoka 2026-12-16; slice B8b, answers 1A–3A of 2026-12-17). They go into the
// same enquiries table, e-mail 6, “Your enquiry” page and admin screens as the old form's (§7.1): the old keys are
// filled where they mean the same (occasion, date, servings, where, budget, dietary, anything, callMe), so lists,
// Turn into an order and the 90-day dietary clearing work unchanged; `v: 2` and the new keys carry the rest. An old
// enquiry has no `v` and reads as before (answer 6A).
import { OCCASIONS as FLOW_OCCASIONS } from "@/components/bespoke-flow/steps";
import {
  AVOID,
  FILLINGS,
  NOT_SURE,
  NOTES_MAX,
  NOTHING,
  SPONGES,
} from "@/components/bespoke-flow/taste-answers";
import {
  BUDGET_MAX,
  BUDGET_STEP,
  PLACE_MAX,
} from "@/components/bespoke-flow/where-answers";
import { PEOPLE_MAX } from "@/components/bespoke-flow/when-answers";
import { IDEA_MAX } from "@/components/bespoke-flow/idea-answer";
import {
  EMPTY_ENQUIRY,
  ENQUIRY_COPY,
  hardErrors,
  type Enquiry,
  type EnquiryAnswers,
  type EnquiryErrors,
} from "./bespoke";
import type { CalendarDate } from "./london-time";
import { formatPrice } from "./money";
import { countCharacters } from "./words";

/** What the new flow adds to an enquiry's answers. */
export type FlowExtra = {
  v: 2;
  people: number | null;
  sponge: string;
  filling: string;
  /** Notes for Linda (step 4); the idea in words is `anything`. */
  notes: string;
  handover: "bring" | "collect" | "";
  budgetPence: number | null;
};
export type FlowEnquiry = Enquiry & FlowExtra;
export type FlowAnswers = EnquiryAnswers & FlowExtra;

export const isFlowAnswers = (
  a: Partial<EnquiryAnswers> | Partial<FlowAnswers>,
): a is FlowAnswers => (a as { v?: number }).v === 2;

/** The occasion as Linda reads it (no sparkle): “Wedding”, “Kid’s party”, “For adults”, “Just because”. */
const OCCASION_WORDS: Record<string, string> = Object.fromEntries(
  FLOW_OCCASIONS.map((o) => [o.id, o.answer.replace(/\s*✦$/, "")]),
);

const str = (v: unknown, max: number) =>
  typeof v === "string" ? v.slice(0, max) : "";
const one = (v: unknown, list: readonly string[]) =>
  typeof v === "string" && list.includes(v) ? v : "";
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" ? (v as Record<string, unknown>) : {};

/**
 * The flow's answers as the page keeps them (summary.ts Details), cleaned: a pill must be one of the drawn pills, a
 * number in its range, text cut at twice its limit (the limits are checked in flowErrors, as on the old form).
 */
export function cleanFlowEnquiry(raw: unknown): FlowEnquiry {
  const d = obj(raw);
  const when = obj(d.when);
  const idea = obj(d.idea);
  const taste = obj(d.taste);
  const where = obj(d.where);
  const about = obj(d.about);
  const people = Number(when.people);
  const budget = where.budget === null ? NaN : Number(where.budget);
  const avoid = Array.isArray(taste.avoid)
    ? AVOID.filter((p) => (taste.avoid as unknown[]).includes(p))
    : [];
  const handover =
    where.handover === "bring" || where.handover === "collect"
      ? where.handover
      : "";
  const place = handover === "bring" ? str(where.place, PLACE_MAX * 2) : "";
  const sponge = one(taste.sponge, SPONGES);
  const filling = one(taste.filling, FILLINGS);
  const flavour = [
    sponge && sponge !== NOT_SURE ? `${sponge} sponge` : "",
    filling && filling !== NOT_SURE ? `${filling} filling` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return {
    ...EMPTY_ENQUIRY,
    v: 2,
    occasion: OCCASION_WORDS[String(d.occasion)] ?? "",
    date: str(when.date, 10),
    people:
      Number.isInteger(people) && people >= 1 && people <= PEOPLE_MAX
        ? people
        : null,
    servings:
      Number.isInteger(people) && people >= 1 && people <= PEOPLE_MAX
        ? `${people} ${people === 1 ? "person" : "people"}`
        : "",
    handover,
    area:
      handover === "collect" ? "Collect" : handover === "bring" ? "Bring" : "",
    venue: place,
    budgetPence:
      Number.isInteger(budget) &&
      budget >= 0 &&
      budget <= BUDGET_MAX &&
      budget % BUDGET_STEP === 0
        ? budget
        : null,
    budget:
      Number.isInteger(budget) && budget >= 0 && budget <= BUDGET_MAX
        ? formatPrice(budget)
        : "",
    sponge,
    filling,
    flavour,
    // “Nothing” is the old form's “None”: no consent needed, nothing for the 90-day clearing to keep.
    dietary: avoid.includes(NOTHING) ? ["None"] : avoid,
    dietaryConsent: taste.consent === true,
    anything: str(idea.text, IDEA_MAX * 2),
    notes: str(taste.notes, NOTES_MAX * 2),
    name: str(about.name, 200),
    email: str(about.email, 254),
    phone: str(about.phone, 40),
    callMe: about.callMe === true,
  };
}

/**
 * The checks that can never be skipped: the old form's (name, contact, consent, the date's range, the lengths), the
 * notes' length, and what the flow itself never lets past (the occasion, how many, the date, where).
 */
export function flowErrors(
  v: FlowEnquiry,
  today: CalendarDate,
): EnquiryErrors & { notes?: string; flow?: string } {
  const e: EnquiryErrors & { notes?: string; flow?: string } = hardErrors(
    v,
    today,
  );
  if (countCharacters(v.notes) > NOTES_MAX) e.notes = ENQUIRY_COPY.anything;
  if (
    !v.occasion ||
    !v.people ||
    !v.date ||
    !v.handover ||
    (v.handover === "bring" && !v.venue.trim())
  )
    e.flow = FLOW_COPY.incomplete;
  return e;
}

/** Sent with gaps: something left as “Not sure yet”, or the budget never moved (note 1893:14777: still sendable). */
export const flowWithGaps = (v: FlowExtra & { dietary: string[] }) =>
  !v.sponge ||
  v.sponge === NOT_SURE ||
  !v.filling ||
  v.filling === NOT_SURE ||
  !v.dietary.length ||
  v.budgetPence === null;

export const FLOW_COPY = {
  incomplete:
    "Nothing was sent — a step is missing an answer. Tap the ??? above to fill it in.",
} as const;

const NOT_ANSWERED = "Not answered";
const or = (v: string | undefined) => v?.trim() || NOT_ANSWERED;
const flavourOr = (v: string) => (!v || v === NOT_SURE ? NOT_ANSWERED : v);
const avoidAnswer = (d: string[] | undefined) =>
  !d?.length ? NOT_ANSWERED : d.includes("None") ? "Nothing" : d.join(", ");
const peopleAnswer = (a: FlowAnswers) => or(a.servings);
const reachAnswer = (callMe: boolean) => (callMe ? "A phone call" : "By email");

/** E-mail 6 rows for a flow enquiry (§8.2 row 6): pills, numbers and the date only — never the words typed. */
export function flowEmailRows(
  a: FlowAnswers,
  date: string,
  pictures: number,
  inspired: string | null,
): [string, string][] {
  const rows: [string, string][] = [
    ["Occasion", or(a.occasion)],
    ["People", peopleAnswer(a)],
    ["Date", date],
    [
      "Where",
      a.handover === "collect"
        ? "Collect from Linda"
        : a.handover === "bring"
          ? "Bring it to them"
          : NOT_ANSWERED,
    ],
    ["Budget", or(a.budget)],
    ["Sponge", flavourOr(a.sponge)],
    ["Filling", flavourOr(a.filling)],
    ["To avoid", avoidAnswer(a.dietary)],
    ["Pictures", pictures ? `${pictures} attached` : "None"],
    ["How to reach you", reachAnswer(a.callMe)],
  ];
  if (inspired) rows.push(["Inspired by", inspired]);
  return rows;
}

const whereAnswer = (a: FlowAnswers) =>
  a.handover === "collect"
    ? "Collect from Linda"
    : a.handover === "bring"
      ? or(a.venue)
      : NOT_ANSWERED;

/** Your enquiry (§7.2) for a flow enquiry: every answer as sent, the words typed included. */
export function flowPageRows(
  a: FlowAnswers,
  contact: { email: string | null; phone: string | null },
  date: string,
  pictures: number,
): [string, string][] {
  const reach =
    (a.callMe || !contact.email) && contact.phone
      ? `A phone call · ${contact.phone}`
      : `By email · ${contact.email ?? ""}`;
  return [
    ["Occasion", or(a.occasion)],
    ["Date of the event", date],
    ["People", peopleAnswer(a)],
    ["Where", whereAnswer(a)],
    ["Budget", or(a.budget)],
    ["Sponge", flavourOr(a.sponge)],
    ["Filling", flavourOr(a.filling)],
    ["To avoid", avoidAnswer(a.dietary)],
    ["How to reach you", reach],
    ["Your idea", a.anything?.trim() ? `“${a.anything.trim()}”` : NOT_ANSWERED],
    ["Notes for Linda", a.notes?.trim() ? `“${a.notes.trim()}”` : "None"],
    ["Pictures", pictures ? `${pictures} attached` : "None"],
  ];
}

/** WHAT THEY ASKED FOR (§9.10) for a flow enquiry; dietary answers cleared after 90 days read “Not answered”. */
export function flowDetailRows(
  a: FlowAnswers,
  date: string,
): [string, string][] {
  const rows: [string, string][] = [
    ["Occasion", or(a.occasion)],
    ["Date", date],
    ["People", peopleAnswer(a)],
    ["Where", whereAnswer(a)],
    ["Budget", or(a.budget)],
    ["Sponge", flavourOr(a.sponge)],
    ["Filling", flavourOr(a.filling)],
    ["To avoid", avoidAnswer(a.dietary)],
  ];
  if (a.callMe) rows.push(["Prefers", "A phone call"]);
  return rows;
}
