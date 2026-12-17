import type { About } from "./about-answers";
import { reachAt } from "./about-answers";
import { shorten } from "./idea-answer";
import { OCCASIONS, type OccasionId } from "./steps";
import { avoidWords, flavourWords, type Taste } from "./taste-answers";
import type { CalendarDate } from "@/lib/london-time";
import { sentenceDate } from "./when-answers";
import type { Where } from "./where-answers";
import { formatPrice } from "@/lib/money";

/** A picture the customer added on step 3: its id, file name and thumbnail (to show it again on a return). */
export type Picture = { id: string; name: string; thumb: string };

/** Everything the customer has answered so far, kept so a step opens with its answers again (slice B8a). */
export type Details = {
  occasion?: OccasionId;
  when?: { people: number; date: CalendarDate };
  idea?: { text: string; pictures: Picture[] };
  taste?: Taste;
  where?: Where;
  about?: About;
};

/** One tappable answer in the summary: its words (null = still open, shown as ???) and the step it changes. */
export type Bit = { key: string; step: number; words: string | null };
export type Piece = string | Bit;

/**
 * The occasion as the summary sentence writes it, after “A … cake” (1893:14707 draws “A wedding cake”). The other
 * three are not drawn (Proposal 11.B8a): each reads with “A … cake”.
 */
const OCCASION_WORDS: Record<OccasionId, string> = {
  wedding: "wedding",
  kids: "kid’s party",
  adults: "grown-up",
  else: "just because ✦",
};

const WORDS_MAX = 28;

/**
 * The summary (1893:14707, note 1893:14777), as four lines of plain words and tappable answers: “A wedding cake for
 * 80 people on 12.06.27, / a vanilla sponge with salted caramel filling, / nuts to avoid, brought to Hopetoun House, /
 * for around £250.” “Linda’s choice of” stands without the “a”; anything still open (Not sure yet, the budget never
 * moved) is null, shown as ??? and still sendable.
 */
export function summaryLines(d: Details, town: string): Piece[][] {
  const people = d.when
    ? `${d.when.people} ${d.when.people === 1 ? "person" : "people"}`
    : null;
  const sponge = d.taste?.sponge ? flavourWords(d.taste.sponge) : null;
  const filling = d.taste?.filling ? flavourWords(d.taste.filling) : null;
  const w = d.where;
  const collect = w?.handover === "collect";
  const place = w?.place.trim() ? shorten(w.place.trim(), WORDS_MAX) : null;
  return [
    [
      "A ",
      {
        key: "occasion",
        step: 1,
        words: d.occasion ? OCCASION_WORDS[d.occasion] : null,
      },
      " cake for ",
      { key: "people", step: 2, words: people },
      " on ",
      {
        key: "date",
        step: 2,
        words: d.when ? sentenceDate(d.when.date) : null,
      },
      ",",
    ],
    [
      sponge === "Linda’s choice of" ? "" : "a ",
      { key: "sponge", step: 4, words: sponge },
      " sponge with ",
      { key: "filling", step: 4, words: filling },
      " filling,",
    ],
    [
      {
        key: "avoid",
        step: 4,
        words: d.taste?.avoid.length ? avoidWords(d.taste.avoid) : null,
      },
      collect ? " to avoid, collected in " : " to avoid, brought to ",
      { key: "place", step: 5, words: collect ? town : place },
      ",",
    ],
    [
      "for around ",
      {
        key: "budget",
        step: 5,
        words: w?.budget == null ? null : formatPrice(w.budget),
      },
      ".",
    ],
  ];
}

/**
 * “plus your notes and 2 pictures” (1893:14707): what came besides the sentence — the idea in words (step 3), the
 * notes for Linda (step 4), the pictures (step 3). Empty when there is none of the three.
 */
export function plusBits(d: Details): Bit[] {
  const bits: Bit[] = [];
  if (d.idea?.text.trim())
    bits.push({ key: "idea", step: 3, words: "your idea" });
  if (d.taste?.notes.trim())
    bits.push({ key: "notes", step: 4, words: "your notes" });
  const n = d.idea?.pictures.length ?? 0;
  if (n)
    bits.push({
      key: "pictures",
      step: 3,
      words: n === 1 ? "1 picture" : `${n} pictures`,
    });
  return bits;
}

/**
 * The small line under “Send it to Linda” (1893:14707): the reply goes to the e-mail; without one, Linda rings.
 */
export function replyLine(
  a: About | undefined,
): { before: string; to: string; after: string } | null {
  if (!a || !reachAt(a)) return null;
  if (a.email.trim())
    return {
      before: "I’ll reply to ",
      to: a.email.trim(),
      after: " within 24 hours. Nothing is booked or paid yet.",
    };
  return {
    before: "I’ll ring you on ",
    to: a.phone.trim(),
    after: " within 24 hours. Nothing is booked or paid yet.",
  };
}

/** One row of the phone's summary list (1912:15023): a small label over the answer; tapping it changes it. */
export type Row = Bit & { label: string };

/**
 * The phone's summary (1912:15023): the same answers as the sentence, as a list — “Occasion / Wedding”, “When /
 * 12.06.27 · 80 people”, “Your idea / notes + 2 pictures”, “Taste / vanilla sponge, salted caramel filling”,
 * “To avoid / nuts”, “Where / Hopetoun House”, “Budget / around £250”, “You / Mairi Sinclair · mairi@…”. Anything
 * still open is null (shown as ???, still sendable); a half-given answer shows what there is.
 */
export function summaryRows(d: Details, town: string): Row[] {
  const join = (parts: (string | null | false | undefined)[], by: string) =>
    parts.filter(Boolean).join(by) || null;
  const occasion = OCCASIONS.find((o) => o.id === d.occasion)?.answer ?? null;
  const people = d.when
    ? `${d.when.people} ${d.when.people === 1 ? "person" : "people"}`
    : null;
  const n = d.idea?.pictures.length ?? 0;
  const idea = join(
    [
      d.idea?.text.trim() && "notes",
      n > 0 && (n === 1 ? "1 picture" : `${n} pictures`),
    ],
    " + ",
  );
  const sponge = d.taste?.sponge ? flavourWords(d.taste.sponge) : null;
  const filling = d.taste?.filling ? flavourWords(d.taste.filling) : null;
  const taste = join(
    [
      sponge && `${sponge} sponge`,
      filling && `${filling} filling`,
      d.taste?.notes.trim() && "your notes",
    ],
    ", ",
  );
  const w = d.where;
  const collect = w?.handover === "collect";
  const place = w?.place.trim() ? shorten(w.place.trim(), WORDS_MAX) : null;
  const a = d.about;
  const you = a ? join([a.name.trim(), reachAt(a)], " · ") : null;
  return [
    { key: "occasion", step: 1, label: "Occasion", words: occasion },
    {
      key: "when",
      step: 2,
      label: "When",
      words: join([d.when && sentenceDate(d.when.date), people], " · "),
    },
    { key: "idea", step: 3, label: "Your idea", words: idea },
    { key: "taste", step: 4, label: "Taste", words: taste },
    {
      key: "avoid",
      step: 4,
      label: "To avoid",
      words: d.taste?.avoid.length ? avoidWords(d.taste.avoid) : null,
    },
    {
      key: "place",
      step: 5,
      label: "Where",
      words: collect ? `collected in ${town}` : place,
    },
    {
      key: "budget",
      step: 5,
      label: "Budget",
      words: w?.budget == null ? null : `around ${formatPrice(w.budget)}`,
    },
    { key: "you", step: 6, label: "You", words: you },
  ];
}
