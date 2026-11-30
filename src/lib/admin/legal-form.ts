// A legal page's editor (§9.12, §4.5): the rules and words for Save.
import { placeholdersIn, PLACEHOLDERS } from "@/lib/placeholders";

export type LegalForm = { intro: string; body: string };
export type LegalErrors = Partial<Record<keyof LegalForm, string>>;
export const LEGAL_LIMITS = { intro: 600, body: 60000 } as const;

const unknownDetail = (t: string) =>
  placeholdersIn(t).some(
    (p) => !(PLACEHOLDERS as readonly string[]).includes(p),
  );
const DETAIL =
  "Use Insert a business detail for phone numbers, prices and the like.";

export function checkLegal(f: LegalForm) {
  const intro = f.intro.trim();
  const body = f.body.trim();
  const errors: LegalErrors = {};
  if (!intro || intro.length > LEGAL_LIMITS.intro)
    errors.intro = "Write the introduction — up to 600 characters.";
  else if (unknownDetail(intro)) errors.intro = DETAIL;
  if (!body.startsWith("## "))
    errors.body =
      "Start with a heading — every heading begins a numbered section with its own link.";
  else if (body.length > LEGAL_LIMITS.body)
    errors.body = "Up to 60,000 characters — split the page or shorten it.";
  else if (unknownDetail(body)) errors.body = DETAIL;
  return Object.keys(errors).length
    ? ({ ok: false, errors } as const)
    : ({ ok: true, value: { intro, body } } as const);
}
