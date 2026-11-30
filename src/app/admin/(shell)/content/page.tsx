import type { Metadata } from "next";
import { connection } from "next/server";
import { ContentScreen } from "@/components/admin/content/content-screen";
import { adminFaqList } from "@/db/admin-faq-repo";
import { connect, databaseUrl } from "@/db/client";
import { readLegalRevision } from "@/db/legal-repo";
import { requireMember } from "@/lib/admin/session";
import { updatedLabel } from "@/lib/legal";
import { LEGAL_SEED } from "@/lib/legal-seed";
import { PAGE_PHOTO_SLOTS } from "@/lib/page-photos";
import { blobMode } from "@/lib/storage";
import { readPagePhotos } from "@/db/page-photo-repo";

export const metadata: Metadata = { title: "Content" };
export const instant = false;

// Content (§9.12; 942:8671, phone 1253:9555) — Owner only.
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    saved?: string;
    deleted?: string;
    page?: string;
    same?: string;
  }>;
}) {
  await connection();
  await requireMember("owner");
  if (!databaseUrl()) return null;
  const q = await searchParams;
  const { db, close } = connect();
  try {
    const [faq, revisions, pagePhotos] = await Promise.all([
      adminFaqList(db),
      Promise.all(LEGAL_SEED.map((p) => readLegalRevision(db, p.slug))),
      readPagePhotos(db),
    ]);
    const photos = PAGE_PHOTO_SLOTS.map((p) => ({
      slot: p.slot,
      label: p.label,
      aspect: p.aspect,
      photo: pagePhotos[p.slot] ?? null,
    }));
    const legal = LEGAL_SEED.map((p, i) => ({
      slug: p.slug,
      title: revisions[i]?.title ?? p.title,
      updated: revisions[i] ? updatedLabel(revisions[i].updatedOn) : null,
    }));
    const saved = legal.find((p) => p.slug === q.page);
    const same = legal.find((p) => p.slug === q.same);
    const notice = q.saved
      ? "Saved — it is on the FAQ page now."
      : q.deleted
        ? "Deleted — it is off the FAQ page."
        : saved
          ? `Saved — ${saved.title} now says “updated ${saved.updated}”.`
          : same
            ? `Nothing had changed — ${same.title} was not saved again.`
            : null;
    return (
      <ContentScreen
        // Drawn fresh when a question changed, not when only the order did: a saved move keeps its focus.
        key={JSON.stringify(
          faq.map((q) => [q.id, q.question, q.category]).sort(),
        )}
        faq={faq}
        legal={legal}
        photos={photos}
        direct={blobMode()}
        notice={notice}
      />
    );
  } finally {
    await close();
  }
}
