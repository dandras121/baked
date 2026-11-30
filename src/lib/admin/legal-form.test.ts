import { describe, expect, it } from "vitest";
import { LEGAL_SEED } from "@/lib/legal-seed";
import { checkLegal } from "./legal-form";

describe("§9.12 a legal page's Save", () => {
  it("every starting page can be saved as it is", () => {
    for (const p of LEGAL_SEED) expect(checkLegal(p).ok, p.slug).toBe(true);
  });

  it("an introduction, a text that starts with a heading, business details only from the list", () => {
    expect(checkLegal({ intro: "", body: "Hello" }).errors).toEqual({
      intro: "Write the introduction — up to 600 characters.",
      body: "Start with a heading — every heading begins a numbered section with its own link.",
    });
    expect(
      checkLegal({ intro: "Hi {phon}", body: "## A\nCall {phone}." }).errors,
    ).toEqual({
      intro:
        "Use Insert a business detail for phone numbers, prices and the like.",
    });
    expect(
      checkLegal({ intro: "x", body: `## A\n${"x".repeat(60001)}` }).errors,
    ).toEqual({
      body: "Up to 60,000 characters — split the page or shorten it.",
    });
  });
});
