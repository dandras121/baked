// The FAQ in the admin (§9.12, Owner): the list in Linda's order, Add a question · Edit · Delete, and drag ⠿ within a
// category. Every change is live on the FAQ page at once (its cache is refreshed by the actions).
import { and, asc, eq, gt, inArray, max, sql } from "drizzle-orm";
import { FAQ_CATEGORIES, type FaqCategory } from "@/lib/faq";
import type { connect } from "./client";
import { faqQuestions } from "./schema";

type Db = ReturnType<typeof connect>["db"];

export type AdminFaq = {
  id: number;
  category: FaqCategory;
  question: string;
  answer: string;
  position: number;
};

/** Every question, in the designed category order, each category in Linda's order. */
export async function adminFaqList(db: Db): Promise<AdminFaq[]> {
  const rows = await db
    .select()
    .from(faqQuestions)
    .orderBy(asc(faqQuestions.position), asc(faqQuestions.id));
  const order = FAQ_CATEGORIES.map((c) => c.key as string);
  return rows
    .map((r) => ({ ...r, category: r.category as FaqCategory }))
    .sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
}

export async function faqById(db: Db, id: number): Promise<AdminFaq | null> {
  const [r] = await db
    .select()
    .from(faqQuestions)
    .where(eq(faqQuestions.id, id));
  return r ? { ...r, category: r.category as FaqCategory } : null;
}

const lastPosition = async (db: Db, category: FaqCategory) =>
  (
    await db
      .select({ n: max(faqQuestions.position) })
      .from(faqQuestions)
      .where(eq(faqQuestions.category, category))
  )[0]?.n ?? 0;

/** Save: a new question goes last in its category; moving one to another category puts it last there. */
export async function saveFaq(
  db: Db,
  id: number | null,
  v: { question: string; category: FaqCategory; answer: string },
): Promise<number | null> {
  if (id === null) {
    const [r] = await db
      .insert(faqQuestions)
      .values({ ...v, position: (await lastPosition(db, v.category)) + 1 })
      .returning({ id: faqQuestions.id });
    return r.id;
  }
  const old = await faqById(db, id);
  if (!old) return null;
  const position =
    old.category === v.category
      ? old.position
      : (await lastPosition(db, v.category)) + 1;
  await db
    .update(faqQuestions)
    .set({ ...v, position })
    .where(eq(faqQuestions.id, id));
  return id;
}

/** Delete this question: the ones after it close the gap. */
export async function deleteFaq(db: Db, id: number): Promise<boolean> {
  const old = await faqById(db, id);
  if (!old) return false;
  await db.delete(faqQuestions).where(eq(faqQuestions.id, id));
  await db
    .update(faqQuestions)
    .set({ position: sql`${faqQuestions.position} - 1` })
    .where(
      and(
        eq(faqQuestions.category, old.category),
        gt(faqQuestions.position, old.position),
      ),
    );
  return true;
}

/** Drag ⠿ within a category: `ids` is the whole category in its new order; anything else is refused. */
export async function reorderFaq(
  db: Db,
  category: FaqCategory,
  ids: number[],
): Promise<boolean> {
  const rows = await db
    .select({ id: faqQuestions.id })
    .from(faqQuestions)
    .where(eq(faqQuestions.category, category));
  const now = new Set(rows.map((r) => r.id));
  if (ids.length !== now.size || ids.some((id) => !now.has(id))) return false;
  await db.transaction(async (tx) => {
    for (const [i, id] of ids.entries())
      await tx
        .update(faqQuestions)
        .set({ position: i + 1 })
        .where(and(eq(faqQuestions.id, id), inArray(faqQuestions.id, ids)));
  });
  return true;
}
