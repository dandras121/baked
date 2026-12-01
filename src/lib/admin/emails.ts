// Settings → Emails (§9.16, §8.1, §11.5): the thirteen rows as Linda reads them, the switches, the two texts she can
// change, and the sends “Send me a test” offers. Pure.
import type { MailSettings } from "@/db/mail-settings-repo";

/** The mail-settings switch behind a switchable row (§8.1 “Switchable”). */
export type SwitchKey = keyof Pick<
  MailSettings,
  "onTheDay" | "collectionDay" | "dailyList" | "yearLater" | "thankYou"
>;

export type EmailRow = {
  /** The e-mail's number in §8.1 (5b is how 5 looks with images blocked). */
  id: string;
  name: string;
  /** WHAT SETS IT OFF */
  trigger: string;
  /** WHEN */
  when: string;
  /** STATE: “Always on”, a switch, or “—” (5b, not a send). */
  state:
    { kind: "always" } | { kind: "switch"; key: SwitchKey } | { kind: "none" };
  /** The template “Send me a test” sends (null for 5b). */
  test: { template: string; data: Record<string, unknown> } | null;
};

const sample = (template: string, more: Record<string, unknown> = {}) => ({
  template,
  data: { sample: true, ...more },
});

/**
 * The rows as drawn (962:9022, phone 965:9062), with the corrected texts of §9.16 and Appendix A (962:9075 · 9081 ·
 * 9129, 1255:9603, 962:9099, 962:9082, 1602:10501, 1255:9609; “Cancelled”, not “Cancelled and refunded”).
 */
export const EMAIL_ROWS: EmailRow[] = [
  {
    id: "1",
    name: "Order confirmed",
    trigger: "A customer pays, or you save an order you added",
    when: "Straight away",
    state: { kind: "always" },
    test: sample("order-confirmed"),
  },
  {
    id: "2",
    name: "Two days before",
    trigger: "The last day to change the order",
    when: "8am, two days before",
    state: { kind: "always" },
    test: sample("two-days-before"),
  },
  {
    id: "3",
    name: "On the day",
    trigger: "A delivery is booked",
    when: "7am that morning",
    state: { kind: "switch", key: "onTheDay" },
    test: sample("on-the-day"),
  },
  {
    id: "3b",
    name: "On the day — collection",
    trigger: "A collection is booked",
    when: "7am that morning",
    state: { kind: "switch", key: "collectionDay" },
    test: sample("collection-day", { collection: true }),
  },
  {
    id: "4",
    name: "Your daily list",
    trigger:
      "6am whenever Today has a row (a handover or someone to ring), to the whole team",
    when: "6am",
    state: { kind: "switch", key: "dailyList" },
    test: sample("daily-list"),
  },
  {
    id: "5",
    name: "A year later",
    trigger: "A year after the date",
    when: "Consent only",
    state: { kind: "switch", key: "yearLater" },
    test: sample("year-later"),
  },
  {
    id: "5b",
    name: "Images blocked",
    trigger: "Fallback wording",
    when: "Never on its own",
    state: { kind: "none" },
    test: null,
  },
  {
    id: "6",
    name: "Enquiry received",
    trigger: "Someone sends an enquiry",
    when: "Straight away",
    state: { kind: "always" },
    test: sample("enquiry-received"),
  },
  {
    id: "8",
    name: "Cancelled",
    trigger: "An order is cancelled (by the customer or you)",
    when: "Straight away",
    state: { kind: "always" },
    test: sample("cancelled"),
  },
  {
    id: "12",
    name: "Your change is saved",
    trigger: "A change is saved — by the customer or you",
    when: "Straight away",
    state: { kind: "always" },
    test: sample("change-saved"),
  },
  {
    id: "13",
    name: "I missed you",
    trigger: "Nobody was in is marked",
    when: "Straight away",
    state: { kind: "always" },
    test: sample("missed-you"),
  },
  {
    id: "15",
    name: "Pay for your cake",
    trigger: "You send a payment link, or a change raises a paid order",
    when: "Straight away",
    state: { kind: "always" },
    test: sample("pay-link"),
  },
  {
    id: "18",
    name: "Thank you (Google review)",
    trigger: "You mark it handed over",
    when: "Next day, 10am",
    state: { kind: "switch", key: "thankYou" },
    test: sample("thank-you"),
  },
];

/** The sends “Send me a test” offers: every row but 5b (not a send). */
export const TEST_SENDS = EMAIL_ROWS.filter((r) => r.test);

export const switchRow = (key: SwitchKey) =>
  EMAIL_ROWS.find((r) => r.state.kind === "switch" && r.state.key === key)!;

export const SWITCH_KEYS = EMAIL_ROWS.flatMap((r) =>
  r.state.kind === "switch" ? [r.state.key] : [],
);

export const isSwitchKey = (k: unknown): k is SwitchKey =>
  SWITCH_KEYS.includes(k as SwitchKey);

/** The line after a switch is saved (§9.16, Proposal). */
export const switchSaved = (key: SwitchKey, on: boolean) =>
  on
    ? "Saved"
    : `Saved — no more ${switchRow(key).name} e-mails until you turn it back on`;

export const SIGN_OFF_MAX = 40;
export const YEAR_NOTE_MAX = 300;

export const EMAIL_WORDS = {
  signOff: `Up to ${SIGN_OFF_MAX} characters — or leave it empty for no sign-off line.`,
  yearNote: `Up to ${YEAR_NOTE_MAX} characters.`,
};

export type EmailTexts = { signOff: string; yearNote: string };
export type EmailTextErrors = Partial<Record<keyof EmailTexts, string>>;

/** The sign-off (0–40 characters, empty = no line) and e-mail 5's note (0–300), tidied (§11.5). */
export function checkEmailTexts(t: EmailTexts) {
  const signOff = String(t.signOff ?? "")
    .trim()
    .replace(/\s+/g, " ");
  // The note keeps Linda's line breaks; only the ends and runs of spaces are tidied.
  const yearNote = String(t.yearNote ?? "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const errors: EmailTextErrors = {};
  if (signOff.length > SIGN_OFF_MAX) errors.signOff = EMAIL_WORDS.signOff;
  if (yearNote.length > YEAR_NOTE_MAX) errors.yearNote = EMAIL_WORDS.yearNote;
  if (Object.keys(errors).length) return { ok: false, errors } as const;
  return { ok: true, value: { signOff, yearNote } } as const;
}

/** A test send's queue key: never an order's, so it is not logged against any order (§9.16). */
export const testKey = (id: string, now: number) => `test:${id}:${now}`;
export const isTestKey = (key: string) => key.startsWith("test:");
export const TEST_PREFIX = "[Test] ";
