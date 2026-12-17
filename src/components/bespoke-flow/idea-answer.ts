/** Step 3's answer on the indicator: the idea's first words, or the pictures when there are no words. */
export const IDEA_MAX = 1000; // as “Anything else” on the old form (§7.1 LIMITS.anythingMax)
const SHOWN = 22;

export function ideaAnswer(text: string, pictures: number): string {
  const t = text.trim().replace(/\s+/g, " ");
  if (t) {
    if (t.length <= SHOWN) return t;
    const cut = t.slice(0, SHOWN);
    const space = cut.lastIndexOf(" ");
    return `${(space > 8 ? cut.slice(0, space) : cut).replace(/[\s,.;:–—-]+$/, "")}…`;
  }
  return pictures === 1 ? "1 picture" : `${pictures} pictures`;
}
