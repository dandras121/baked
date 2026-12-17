import { ENQUIRY_COPY, LIMITS } from "@/lib/bespoke";
import { isEmail } from "@/lib/contact";
import { toE164 } from "@/lib/phone";
import { countCharacters } from "@/lib/words";

/**
 * Step 6, “Nice to meet you.” (Figma 1893:14646, popups 1893:14756 / 14764, note 1893:14777): the name (2–80) and at
 * least one way to reach them; “I’d rather talk it through on the phone” makes the phone needed. Neither can be
 * skipped (answer 4A). The checks and their words are the old form's (§7.1 hardErrors, ENQUIRY_COPY), so the server
 * agrees with the page.
 */
export type About = {
  name: string;
  email: string;
  phone: string;
  callMe: boolean;
};
export type AboutBlank = "name" | "contact";
export const EMPTY_ABOUT: About = {
  name: "",
  email: "",
  phone: "",
  callMe: false,
};

export function nameProblem(name: string): string | null {
  const n = countCharacters(name.trim());
  return n < LIMITS.nameMin || n > LIMITS.nameMax ? ENQUIRY_COPY.name : null;
}

export type ContactProblems = Partial<
  Record<"email" | "phone" | "contact", string>
>;

export function contactProblems(a: About): ContactProblems {
  const e: ContactProblems = {};
  const email = a.email.trim();
  const phone = a.phone.trim();
  if (email && !isEmail(email)) e.email = ENQUIRY_COPY.email;
  if (phone && !toE164(phone)) e.phone = ENQUIRY_COPY.phone;
  if (a.callMe && !phone) e.phone = ENQUIRY_COPY.callMe;
  if (!email && !phone && !e.phone) e.contact = ENQUIRY_COPY.contact;
  return e;
}

/** The first blank still without a good answer. */
export function nextAboutBlank(a: About): AboutBlank | null {
  if (nameProblem(a.name)) return "name";
  if (Object.keys(contactProblems(a)).length) return "contact";
  return null;
}

/** What goes into “Reach me at …”: the e-mail, or the phone when there is none (note 1893:14777). */
export const reachAt = (a: About) => a.email.trim() || a.phone.trim();

/** Step 6's answer on the indicator: the name. */
export const aboutAnswer = (a: About) => a.name.trim();
