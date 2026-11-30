// The admin text editor's small format (§9.12, §11.8) — what Linda's FAQ answers and legal pages are stored as, and
// the editor document (TipTap JSON) it is edited as. Stored: paragraphs split by a blank line, “## ” / “### ”
// headings, “- ” and “1. ” lists, [text](href) links, **bold**, and {placeholders}, shown in the editor as chips
// that cannot be edited.
import { parseInline } from "./legal";
import { PLACEHOLDERS, type Placeholder } from "./placeholders";

export type Mark = { type: "link"; attrs: { href: string } } | { type: "bold" };
export type InlineNode =
  | { type: "text"; text: string; marks?: Mark[] }
  | { type: "placeholder"; attrs: { name: Placeholder }; marks?: Mark[] };
export type Paragraph = { type: "paragraph"; content?: InlineNode[] };
/** A legal page's heading: level 2 starts a section (its fixed anchor kept), level 3 is a subheading. */
export type Heading = {
  type: "heading";
  attrs: { level: 2 | 3; anchor?: string | null };
  content?: InlineNode[];
};
export type ListItem = { type: "listItem"; content?: Paragraph[] };
export type List = {
  type: "bulletList" | "orderedList";
  attrs?: Record<string, unknown>;
  content?: ListItem[];
};
export type Block = Paragraph | Heading | List;
export type Doc = { type: "doc"; content: Block[] };

const TOKEN = /\{([a-z_]+)\}/g;
const known = (k: string): k is Placeholder =>
  (PLACEHOLDERS as readonly string[]).includes(k);

/** A link Linda may add: a page of the site (“/delivery”), a place on the page (“#cookie-preferences”), https,
 *  e-mail or phone (“tel:{phone}” too). */
export function safeHref(href: string): boolean {
  const h = href.trim();
  return (
    /^\/(?!\/)\S*$/.test(h) ||
    /^#[a-z0-9-]+$/.test(h) ||
    /^(https:\/\/|mailto:|tel:)\S+$/.test(h)
  );
}

function textWithChips(text: string, marks?: Mark[]): InlineNode[] {
  const out: InlineNode[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (!known(m[1])) continue;
    if (m.index > last)
      out.push({
        type: "text",
        text: text.slice(last, m.index),
        ...(marks && { marks }),
      });
    out.push({
      type: "placeholder",
      attrs: { name: m[1] },
      ...(marks && { marks }),
    });
    last = m.index + m[0].length;
  }
  if (last < text.length)
    out.push({ type: "text", text: text.slice(last), ...(marks && { marks }) });
  return out;
}

const inlineNodes = (text: string): InlineNode[] =>
  parseInline(text).flatMap((i) =>
    i.kind === "text"
      ? textWithChips(i.text)
      : i.kind === "bold"
        ? textWithChips(i.text, [{ type: "bold" }])
        : textWithChips(i.text, [{ type: "link", attrs: { href: i.href } }]),
  );

const withContent = <T extends { content?: unknown[] }>(node: T): T =>
  node.content && node.content.length ? node : { ...node, content: undefined };

const paragraph = (text: string): Paragraph =>
  withContent({ type: "paragraph", content: inlineNodes(text) });

/**
 * Stored text → the editor document. Line by line: “## ” a heading (with “{#anchor}”), “### ” a subheading, “- ” and
 * “1. ” list items (a blank line ends a list), other lines one paragraph until a blank line.
 */
export function toDoc(stored: string): Doc {
  const content: Block[] = [];
  let text: string[] = [];
  let gap = true;
  const flush = () => {
    if (text.length) content.push(paragraph(text.join(" ")));
    text = [];
  };
  for (const raw of stored.split("\n")) {
    const line = raw.trim();
    const heading = /^(#{2,3}) (.*?)(?:\s*\{#([a-z0-9-]+)\})?$/.exec(line);
    const item = /^(- |\d+\.\s+)(.*)$/.exec(line);
    if (!line || heading || item) flush();
    if (!line) {
      gap = true;
      continue;
    }
    if (heading) {
      const level = heading[1].length as 2 | 3;
      content.push(
        withContent({
          type: "heading",
          attrs: { level, anchor: heading[3] ?? null },
          content: inlineNodes(heading[2]),
        }),
      );
    } else if (item) {
      const type = item[1] === "- " ? "bulletList" : "orderedList";
      const last = content.at(-1);
      const li: ListItem = { type: "listItem", content: [paragraph(item[2])] };
      if (last && last.type === type && !gap) (last as List).content!.push(li);
      else content.push({ type, content: [li] });
    } else text.push(line);
    gap = false;
  }
  flush();
  return {
    type: "doc",
    content: content.length ? content : [{ type: "paragraph" }],
  };
}

function inline(nodes: InlineNode[] = []): string {
  let out = "";
  for (const n of nodes) {
    const link = n.marks?.find((m) => m.type === "link");
    const bold = n.marks?.some((m) => m.type === "bold");
    let t = n.type === "placeholder" ? `{${n.attrs.name}}` : n.text;
    if (bold && t.trim()) t = `**${t}**`;
    if (link && link.type === "link" && safeHref(link.attrs.href))
      t = `[${t}](${link.attrs.href.trim()})`;
    out += t;
  }
  // Neighbouring pieces with the same mark are one: “**a****b**” → “**ab**”, “[a](x)[b](x)” → “[ab](x)”.
  return out
    .replace(/\*\*\*\*/g, "")
    .replace(/\[([^\]]*)\]\(([^)\s]+)\)\[([^\]]*)\]\(\2\)/g, "[$1$3]($2)")
    .replace(/[ \t]+/g, " ")
    .trim();
}

/** The editor document → stored text (empty blocks dropped, spaces tidied, lists numbered from 1). */
export function fromDoc(doc: Doc): string {
  const out: string[] = [];
  for (const b of doc.content) {
    if (b.type === "paragraph") {
      const t = inline(b.content);
      if (t) out.push(t);
    } else if (b.type === "heading") {
      const t = inline(b.content);
      if (t)
        out.push(
          `${"#".repeat(b.attrs.level)} ${t}${b.attrs.anchor ? ` {#${b.attrs.anchor}}` : ""}`,
        );
    } else {
      const items = (b.content ?? [])
        .map((li) =>
          (li.content ?? [])
            .map((p) => inline(p.content))
            .join(" ")
            .trim(),
        )
        .filter(Boolean);
      if (items.length)
        out.push(
          items
            .map((t, i) =>
              b.type === "orderedList" ? `${i + 1}. ${t}` : `- ${t}`,
            )
            .join("\n"),
        );
    }
  }
  return out.join("\n\n");
}

/** The chips' words in the editor (§11.8): what each placeholder stands for. */
export const PLACEHOLDER_LABELS: Record<Placeholder, string> = {
  trading_name: "trading name",
  legal_name: "legal name",
  phone: "phone",
  email: "e-mail",
  address: "address",
  postcode: "postcode",
  town: "town",
  delivery_area: "delivery area",
  delivery_charge: "delivery charge",
  second_attempt_fee: "second-attempt fee",
  lead_time_words: "lead time",
  bespoke_lead_time_words: "bespoke lead time",
  bespoke_minimum: "bespoke minimum",
  kitchen_handles: "allergens in the kitchen",
  council: "council",
  hygiene_rating: "hygiene rating",
};
