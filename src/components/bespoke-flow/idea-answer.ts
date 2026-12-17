/** Step 3's answer on the indicator: the idea's first words, or the pictures when there are no words. */
export const IDEA_MAX = 1000; // as “Anything else” on the old form (§7.1 LIMITS.anythingMax)
const SHOWN = 22;

/** Words for the indicator: kept whole up to 22 characters (or `max`), else cut at a word with “…”. */
export function shorten(text: string, max = SHOWN): string {
  const t = text.trim().replace(/\s+/g, " ");
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > 8 ? cut.slice(0, space) : cut).replace(/[\s,.;:·–—&-]+$/, "")}…`;
}

export function ideaAnswer(text: string, pictures: number): string {
  if (text.trim()) return shorten(text);
  return pictures === 1 ? "1 picture" : `${pictures} pictures`;
}
