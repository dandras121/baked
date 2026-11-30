// Add a question · Edit (§9.12, §4.4): the form's rules and words.
import { FAQ_CATEGORIES, type FaqCategory } from "@/lib/faq";
import { placeholdersIn, PLACEHOLDERS } from "@/lib/placeholders";

export type FaqForm = { question: string; category: string; answer: string };
export type FaqErrors = Partial<Record<keyof FaqForm, string>>;
export const FAQ_LIMITS = { question: 140, answer: 2000 } as const;

export function checkFaq(f: FaqForm) {
  const errors: FaqErrors = {};
  const question = f.question.trim().replace(/\s+/g, " ");
  const answer = f.answer.trim();
  if (!question || question.length > FAQ_LIMITS.question)
    errors.question = "Type the question — up to 140 characters.";
  if (!FAQ_CATEGORIES.some((c) => c.key === f.category))
    errors.category = "Choose where it goes.";
  if (!answer || answer.length > FAQ_LIMITS.answer)
    errors.answer = "Write the answer — up to 2,000 characters.";
  else if (
    placeholdersIn(answer).some(
      (p) => !(PLACEHOLDERS as readonly string[]).includes(p),
    )
  )
    errors.answer =
      "Use Insert a business detail for phone numbers, prices and the like.";
  return Object.keys(errors).length
    ? ({ ok: false, errors } as const)
    : ({
        ok: true,
        value: { question, category: f.category as FaqCategory, answer },
      } as const);
}
