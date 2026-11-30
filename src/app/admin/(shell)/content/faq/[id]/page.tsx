import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { FaqFormScreen } from "@/components/admin/content/faq-form";
import { faqById } from "@/db/admin-faq-repo";
import { connect, databaseUrl } from "@/db/client";
import { requireMember } from "@/lib/admin/session";

export const metadata: Metadata = { title: "A question" };
export const instant = false;

/** When this page was asked for: the form's key, so every visit starts from the saved text. */
const visitStamp = () => Date.now();

// Add a question · Edit (§9.12) — Owner only. /admin/content/faq/new opens empty.
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  await requireMember("owner");
  const raw = (await params).id;
  // A fresh form on every visit (an earlier visit's typing must not come back).
  const visit = visitStamp();
  if (raw === "new")
    return (
      <FaqFormScreen
        key={`new-${visit}`}
        id={null}
        initial={{ question: "", category: "", answer: "" }}
      />
    );
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0 || !databaseUrl()) notFound();
  const { db, close } = connect();
  try {
    const q = await faqById(db, id);
    if (!q) notFound();
    return (
      <FaqFormScreen
        key={`${id}-${visit}`}
        id={id}
        initial={{
          question: q.question,
          category: q.category,
          answer: q.answer,
        }}
      />
    );
  } finally {
    await close();
  }
}
