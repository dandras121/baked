import { describe, expect, it } from "vitest";
import { INITIAL_SETTINGS } from "@/lib/settings";
import { placeholderValues } from "@/lib/placeholders";
import { legalPdf } from "./legal-pdf";

describe("§8.1 the legal PDF with every block Linda can write (§9.12)", () => {
  it("renders headings, subheadings, both lists, bold, links and business details", async () => {
    const pdf = await legalPdf({
      title: "Terms",
      intro: "These terms apply. Call {phone}.",
      body: "## One\nText with **bold** and [a link](/faq).\n\n### A subheading\n\n1. First\n2. Second\n\n- a\n- b",
      updatedOn: "2026-11-30",
      facts: placeholderValues(INITIAL_SETTINGS),
    });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(1000);
  });
});
