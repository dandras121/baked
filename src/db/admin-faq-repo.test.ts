import { like } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  adminFaqList,
  deleteFaq,
  faqById,
  reorderFaq,
  saveFaq,
} from "./admin-faq-repo";
import { connect } from "./client";
import { ensureFaq } from "./faq-repo";
import { faqQuestions } from "./schema";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("database: the FAQ in the admin (§9.12)", () => {
  const conn = url ? connect(url) : null;
  const db = () => conn!.db;
  const kitchen = async () =>
    (await adminFaqList(db())).filter((q) => q.category === "kitchen");

  beforeAll(async () => {
    await migrate(db(), { migrationsFolder: "drizzle" });
    await ensureFaq(db());
    await db().delete(faqQuestions).where(like(faqQuestions.question, "Zz %"));
  });
  afterAll(async () => {
    await db().delete(faqQuestions).where(like(faqQuestions.question, "Zz %"));
    await conn?.close();
  });

  it("a new question goes last in its category; moving it to another puts it last there; categories in the designed order", async () => {
    const a = (await saveFaq(db(), null, {
      question: "Zz first?",
      category: "kitchen",
      answer: "Yes, call {phone}.",
    }))!;
    const b = (await saveFaq(db(), null, {
      question: "Zz second?",
      category: "kitchen",
      answer: "No.",
    }))!;
    let list = await kitchen();
    expect(list.slice(-2).map((q) => q.id)).toEqual([a, b]);
    await saveFaq(db(), a, {
      question: "Zz first?",
      category: "paying",
      answer: "Yes.",
    });
    const all = await adminFaqList(db());
    expect(all.filter((q) => q.category === "paying").at(-1)?.id).toBe(a);
    const cats = all.map((q) => q.category);
    expect(cats.indexOf("paying")).toBeLessThan(cats.indexOf("kitchen"));
    list = await kitchen();
    expect(list.at(-1)?.id).toBe(b);
    expect((await faqById(db(), a))?.answer).toBe("Yes.");
    expect(
      await saveFaq(db(), 999999, {
        question: "Zz gone?",
        category: "paying",
        answer: "x",
      }),
    ).toBeNull();
  });

  it("drag within a category; a list that does not match is refused; delete closes the gap", async () => {
    const before = await kitchen();
    const ids = before.map((q) => q.id);
    const reversed = [...ids].reverse();
    expect(await reorderFaq(db(), "kitchen", reversed)).toBe(true);
    expect((await kitchen()).map((q) => [q.id, q.position])).toEqual(
      reversed.map((id, i) => [id, i + 1]),
    );
    expect(await reorderFaq(db(), "kitchen", reversed.slice(1))).toBe(false);
    const gone = reversed[0];
    expect(await deleteFaq(db(), gone)).toBe(true);
    expect((await kitchen()).map((q) => q.position)).toEqual(
      reversed.slice(1).map((_, i) => i + 1),
    );
    expect(await deleteFaq(db(), gone)).toBe(false);
    // The one deleted was the Zz question (last before the reverse); the seeded ones go back in their order.
    expect((await faqById(db(), gone)) === null).toBe(true);
    expect(
      await reorderFaq(
        db(),
        "kitchen",
        ids.filter((id) => id !== gone),
      ),
    ).toBe(true);
  });
});
