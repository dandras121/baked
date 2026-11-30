import { describe, expect, it } from "vitest";
import { fromDoc, safeHref, toDoc } from "./rich-text";

describe("§9.12 / §11.8 the editor's small format", () => {
  it("placeholders become chips and come back as {name}; links and bold survive", () => {
    const stored =
      "Call {phone} or see [delivery](/delivery-and-collection).\n\n**Free** from {town}.";
    const doc = toDoc(stored);
    expect(doc.content[0].content).toEqual([
      { type: "text", text: "Call " },
      { type: "placeholder", attrs: { name: "phone" } },
      { type: "text", text: " or see " },
      {
        type: "text",
        text: "delivery",
        marks: [{ type: "link", attrs: { href: "/delivery-and-collection" } }],
      },
      { type: "text", text: "." },
    ]);
    expect(fromDoc(doc)).toBe(stored);
  });

  it("an unknown {word} stays text; empty paragraphs and extra spaces go", () => {
    const doc = toDoc("Hello {nobody}");
    expect(doc.content[0].content).toEqual([
      { type: "text", text: "Hello {nobody}" },
    ]);
    expect(
      fromDoc({
        type: "doc",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "  a   b " }] },
          { type: "paragraph" },
          { type: "paragraph", content: [{ type: "text", text: "c" }] },
        ],
      }),
    ).toBe("a b\n\nc");
  });

  it("neighbouring pieces with the same link are one link; an unsafe link is dropped to its text", () => {
    const href = { type: "link" as const, attrs: { href: "/faq" } };
    expect(
      fromDoc({
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "the ", marks: [href] },
              { type: "text", text: "FAQ", marks: [href] },
              {
                type: "text",
                text: " here",
                marks: [
                  { type: "link", attrs: { href: "javascript:alert(1)" } },
                ],
              },
            ],
          },
        ],
      }),
    ).toBe("[the FAQ](/faq) here");
  });

  it("links Linda may add", () => {
    for (const ok of [
      "/delivery",
      "https://instagram.com/x",
      "mailto:a@b.co",
      "tel:+447884199103",
    ])
      expect(safeHref(ok)).toBe(true);
    for (const no of [
      "//evil.com",
      "http://x.com",
      "javascript:x",
      "delivery",
      "",
    ])
      expect(safeHref(no)).toBe(false);
  });
});
