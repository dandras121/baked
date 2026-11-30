// The admin text editor's small format (§9.12, §11.8) — what Linda's FAQ answers and legal pages are stored as, and
// the editor document (TipTap JSON) it is edited as. Stored: paragraphs split by a blank line, [text](href) links,
// **bold**, and {placeholders}, shown in the editor as chips that cannot be edited.
import { parseInline } from "./legal";
import { PLACEHOLDERS, type Placeholder } from "./placeholders";

export type Mark = { type: "link"; attrs: { href: string } } | { type: "bold" };
export type InlineNode =
  | { type: "text"; text: string; marks?: Mark[] }
  | { type: "placeholder"; attrs: { name: Placeholder } };
export type Paragraph = { type: "paragraph"; content?: InlineNode[] };
export type Doc = { type: "doc"; content: Paragraph[] };

const TOKEN = /\{([a-z_]+)\}/g;
const known = (k: string): k is Placeholder =>
  (PLACEHOLDERS as readonly string[]).includes(k);

/** A link Linda may add: a page of the site (“/delivery”), https, e-mail or phone. */
export function safeHref(href: string): boolean {
  const h = href.trim();
  return /^\/(?!\/)\S*$/.test(h) || /^(https:\/\/|mailto:|tel:)\S+$/.test(h);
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
    out.push({ type: "placeholder", attrs: { name: m[1] } });
    last = m.index + m[0].length;
  }
  if (last < text.length)
    out.push({ type: "text", text: text.slice(last), ...(marks && { marks }) });
  return out;
}

/** Stored text → the editor document. */
export function toDoc(stored: string): Doc {
  const paras = stored
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);
  return {
    type: "doc",
    content: (paras.length ? paras : [""]).map((p) => {
      const content = parseInline(p).flatMap((i) =>
        i.kind === "text"
          ? textWithChips(i.text)
          : i.kind === "bold"
            ? textWithChips(i.text, [{ type: "bold" }])
            : textWithChips(i.text, [
                { type: "link", attrs: { href: i.href } },
              ]),
      );
      return content.length
        ? { type: "paragraph", content }
        : { type: "paragraph" };
    }),
  };
}

function inline(nodes: InlineNode[] = []): string {
  let out = "";
  for (const n of nodes) {
    if (n.type === "placeholder") {
      out += `{${n.attrs.name}}`;
      continue;
    }
    const link = n.marks?.find((m) => m.type === "link");
    const bold = n.marks?.some((m) => m.type === "bold");
    let t = n.text;
    if (bold && t.trim()) t = `**${t}**`;
    if (link && link.type === "link" && safeHref(link.attrs.href))
      t = `[${t}](${link.attrs.href.trim()})`;
    out += t;
  }
  // Neighbouring pieces with the same mark are one: “**a****b**” → “**ab**”, “[a](x)[b](x)” → “[ab](x)”.
  return out
    .replace(/\*\*\*\*/g, "")
    .replace(/\[([^\]]*)\]\(([^)\s]+)\)\[([^\]]*)\]\(\2\)/g, "[$1$3]($2)");
}

/** The editor document → stored text (empty paragraphs dropped, spaces tidied). */
export function fromDoc(doc: Doc): string {
  return doc.content
    .map((p) =>
      inline(p.content)
        .replace(/[ \t]+/g, " ")
        .trim(),
    )
    .filter(Boolean)
    .join("\n\n");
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
