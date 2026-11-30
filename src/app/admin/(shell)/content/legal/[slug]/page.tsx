import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { LegalFormScreen } from "@/components/admin/content/legal-form";
import { connect, databaseUrl } from "@/db/client";
import { legalRevisionCount, readLegalRevision } from "@/db/legal-repo";
import { requireMember } from "@/lib/admin/session";
import { updatedLabel } from "@/lib/legal";
import { LEGAL_SEED } from "@/lib/legal-seed";

export const metadata: Metadata = { title: "Page copy" };
export const instant = false;

/** When this page was asked for: the form's key, so every visit starts from the saved text. */
const visitStamp = () => Date.now();

// A legal page's editor (§9.12) — Owner only.
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await connection();
  await requireMember("owner");
  const { slug } = await params;
  const page = LEGAL_SEED.find((p) => p.slug === slug);
  if (!page || !databaseUrl()) notFound();
  const visit = visitStamp();
  const { db, close } = connect();
  try {
    const [now, revisions] = await Promise.all([
      readLegalRevision(db, page.slug),
      legalRevisionCount(db, page.slug),
    ]);
    return (
      <LegalFormScreen
        key={`${slug}-${visit}`}
        slug={page.slug}
        title={now?.title ?? page.title}
        updated={now ? updatedLabel(now.updatedOn) : null}
        revisions={revisions}
        initial={{
          intro: now?.intro ?? page.intro,
          body: now?.body ?? page.body,
        }}
      />
    );
  } finally {
    await close();
  }
}
