import { describe, expect, it } from "vitest";
import { checkFaq } from "./faq-form";

describe("§9.12 Add a question", () => {
  it("question up to 140, a category, answer up to 2,000; spaces tidied", () => {
    expect(
      checkFaq({
        question: "  How do I  pay? ",
        category: "paying",
        answer: " By card. ",
      }),
    ).toEqual({
      ok: true,
      value: {
        question: "How do I pay?",
        category: "paying",
        answer: "By card.",
      },
    });
    expect(
      checkFaq({ question: "", category: "nope", answer: "" }).errors,
    ).toEqual({
      question: "Type the question — up to 140 characters.",
      category: "Choose where it goes.",
      answer: "Write the answer — up to 2,000 characters.",
    });
    expect(
      checkFaq({
        question: "x".repeat(141),
        category: "paying",
        answer: "x".repeat(2001),
      }).errors,
    ).toEqual({
      question: "Type the question — up to 140 characters.",
      answer: "Write the answer — up to 2,000 characters.",
    });
  });

  it("a {word} that is not a business detail is refused, so a typo never reaches a customer", () => {
    expect(
      checkFaq({ question: "Q?", category: "paying", answer: "Call {phon}." })
        .errors,
    ).toEqual({
      answer:
        "Use Insert a business detail for phone numbers, prices and the like.",
    });
    expect(
      checkFaq({ question: "Q?", category: "paying", answer: "Call {phone}." })
        .ok,
    ).toBe(true);
  });
});
