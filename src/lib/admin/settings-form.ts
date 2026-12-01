// Settings · Save (§9.14, §11.1): the form's fields as typed, the rules and the words. Pure.
import { UK_ALLERGENS, type Allergen } from "@/lib/constants";
import { isEmail } from "@/lib/contact";
import { isUkPostcode, normalisePostcode } from "@/lib/handover";
import { formatPrice } from "@/lib/money";
import { toE164 } from "@/lib/phone";
import type { Settings } from "@/lib/settings";

export type SettingsForm = {
  bespokeMinimum: string;
  deliveryArea: string;
  deliveryCharge: string;
  secondAttempt: string;
  beyondTheArea: string;
  postcodeDistricts: string;
  tradingName: string;
  legalName: string;
  phone: string;
  email: string;
  addressLine: string;
  postcode: string;
  town: string;
  hygieneRating: string;
  council: string;
  kitchenHandles: Allergen[];
  instagram: string;
  facebookUrl: string;
  facebookLabel: string;
};
export type SettingsErrors = Partial<Record<keyof SettingsForm, string>>;
/** The fields of Settings this form changes (the capacity is Availability's, §9.11). */
export type SettingsValues = Omit<
  Settings,
  "dailyCap" | "weeklyCap" | "leadTimeDays" | "bespokeLeadTimeWeeks"
>;

/** “£160”, “160”, “1,000.50” → pence; “Free” → 0; anything else → null. */
export function parsePounds(text: string): number | null {
  const t = text.trim().toLowerCase().replace(/^£/, "").replace(/,/g, "");
  if (t === "free") return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}

/** £0 shows as “Free” (§9.14); a whole number of pounds without pence. */
export const moneyField = (pence: number, free = true) =>
  pence === 0 && free ? "Free" : formatPrice(pence);

/** The form as Linda sees it, from the saved Settings. */
export function settingsToForm(s: Settings): SettingsForm {
  return {
    bespokeMinimum: moneyField(s.bespokeMinimumPence, false),
    deliveryArea: s.deliveryArea,
    deliveryCharge: moneyField(s.deliveryChargePence),
    secondAttempt: moneyField(s.secondAttemptFeePence, false),
    beyondTheArea: s.beyondTheArea,
    postcodeDistricts: s.postcodeDistricts,
    tradingName: s.tradingName,
    legalName: s.legalName,
    phone: s.phone,
    email: s.email,
    addressLine: s.addressLine,
    postcode: s.postcode,
    town: s.town,
    hygieneRating: s.hygieneRating,
    council: s.council,
    kitchenHandles: s.kitchenHandles,
    instagram: s.instagram.label,
    facebookUrl: s.facebook.url,
    facebookLabel: s.facebook.label,
  };
}

const DISTRICT = /^[A-Z]{1,2}\d{1,2}[A-Z]?$/;
const RANGE = /^([A-Z]{1,2})(\d{1,2})\s*[–-]\s*([A-Z]{1,2})?(\d{1,2})$/;

/** “EH1–EH42, EH47” — districts and same-letter ranges; tidied to “EH1–EH42, EH47”. Null when a part is not one. */
export function tidyDistricts(text: string): string | null {
  const parts = text
    .split(",")
    .map((p) => p.trim().toUpperCase())
    .filter(Boolean);
  if (!parts.length) return null;
  const out: string[] = [];
  for (const p of parts) {
    const r = RANGE.exec(p);
    if (r) {
      if ((r[3] && r[3] !== r[1]) || +r[2] > +r[4]) return null;
      out.push(`${r[1]}${r[2]}–${r[1]}${r[4]}`);
    } else if (DISTRICT.test(p)) out.push(p);
    else return null;
  }
  return out.join(", ");
}

/** Instagram: “@handle” or its address → the profile address and “@handle” (§9.14). */
export function instagramOf(
  text: string,
): { url: string; label: string } | null {
  const t = text.trim();
  const m =
    /^@?([A-Za-z0-9._]{1,30})$/.exec(t) ??
    /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([A-Za-z0-9._]{1,30})\/?(?:\?.*)?$/i.exec(
      t,
    );
  if (!m) return null;
  return { url: `https://www.instagram.com/${m[1]}`, label: `@${m[1]}` };
}

const FACEBOOK = /^https:\/\/(www\.|m\.)?facebook\.com\/\S+$/i;

export const SETTINGS_WORDS = {
  bespokeMinimum: "£1 to £5,000.",
  deliveryCharge: "£0 (Free) to £1,000.",
  secondAttempt: "£0 — the redelivery is then free — or £0.30 to £1,000.",
  postcodeDistricts: "EH1–EH42 or EH47 are fine; “Edinburgh” is not.",
  phone: "A UK number, or an international one with its country code.",
  email: "That does not look like a full e-mail address.",
  postcode: "A UK postcode, like EH52 6SZ.",
  kitchenHandles:
    "Tick at least one — the cake pages say what the kitchen handles.",
  instagram: "Your Instagram @name, or its address.",
  facebookUrl: "The full address of the page: https://facebook.com/…",
  required: (what: string, max: number) =>
    `Write the ${what} — up to ${max} characters.`,
};

const TEXT: [keyof SettingsForm, string, number][] = [
  ["deliveryArea", "delivery area", 80],
  ["beyondTheArea", "words for beyond the area", 80],
  ["tradingName", "trading name", 80],
  ["legalName", "legal name", 120],
  ["addressLine", "street and town", 120],
  ["town", "town", 60],
  ["hygieneRating", "hygiene rating", 40],
  ["council", "council", 100],
  ["facebookLabel", "Facebook label", 60],
];

export function checkSettings(f: SettingsForm) {
  const e: SettingsErrors = {};
  const tidy = (s: string) => s.trim().replace(/\s+/g, " ");
  for (const [k, what, max] of TEXT) {
    const v = tidy(String(f[k] ?? ""));
    if (!v || v.length > max) e[k] = SETTINGS_WORDS.required(what, max);
  }
  const bespoke = parsePounds(f.bespokeMinimum);
  if (bespoke === null || bespoke < 100 || bespoke > 500000)
    e.bespokeMinimum = SETTINGS_WORDS.bespokeMinimum;
  const delivery = parsePounds(f.deliveryCharge);
  if (delivery === null || delivery > 100000)
    e.deliveryCharge = SETTINGS_WORDS.deliveryCharge;
  const second = parsePounds(f.secondAttempt);
  if (second === null || (second > 0 && second < 30) || second > 100000)
    e.secondAttempt = SETTINGS_WORDS.secondAttempt;
  const districts = tidyDistricts(f.postcodeDistricts);
  if (!districts) e.postcodeDistricts = SETTINGS_WORDS.postcodeDistricts;
  if (!toE164(f.phone)) e.phone = SETTINGS_WORDS.phone;
  if (!isEmail(f.email.trim())) e.email = SETTINGS_WORDS.email;
  if (!isUkPostcode(f.postcode)) e.postcode = SETTINGS_WORDS.postcode;
  // Linda's order stays (the sentence reads in it); a new tick goes last.
  const handles = [...new Set(f.kitchenHandles)].filter((a) =>
    (UK_ALLERGENS as readonly string[]).includes(a),
  );
  if (!handles.length) e.kitchenHandles = SETTINGS_WORDS.kitchenHandles;
  const instagram = instagramOf(f.instagram);
  if (!instagram) e.instagram = SETTINGS_WORDS.instagram;
  if (!FACEBOOK.test(f.facebookUrl.trim()))
    e.facebookUrl = SETTINGS_WORDS.facebookUrl;
  if (Object.keys(e).length) return { ok: false, errors: e } as const;
  const value: SettingsValues = {
    bespokeMinimumPence: bespoke!,
    deliveryArea: tidy(f.deliveryArea),
    deliveryChargePence: delivery!,
    secondAttemptFeePence: second!,
    beyondTheArea: tidy(f.beyondTheArea),
    postcodeDistricts: districts!,
    tradingName: tidy(f.tradingName),
    legalName: tidy(f.legalName),
    // Shown exactly as saved (§9.14), only tidied.
    phone: tidy(f.phone),
    email: f.email.trim(),
    addressLine: tidy(f.addressLine),
    postcode: normalisePostcode(f.postcode),
    town: tidy(f.town),
    hygieneRating: tidy(f.hygieneRating),
    council: tidy(f.council),
    kitchenHandles: handles,
    instagram: instagram!,
    facebook: { url: f.facebookUrl.trim(), label: tidy(f.facebookLabel) },
  };
  return { ok: true, value } as const;
}
