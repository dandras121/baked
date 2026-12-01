import type { Metadata } from "next";
import { connection } from "next/server";
import { GalleryScreen } from "@/components/admin/gallery/gallery-screen";
import { adminGalleryList } from "@/db/admin-gallery-repo";
import { connect, databaseUrl } from "@/db/client";
import { requireMember } from "@/lib/admin/session";
import { blobMode } from "@/lib/storage";

export const metadata: Metadata = { title: "Gallery" };
export const instant = false;

// Gallery (§9.18; 1633:11774, phone 1640:11889; Edit photo ?edit={id}, phone 1640:12148) — Owner only.
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    edit?: string;
    saved?: string;
    added?: string;
    replaced?: string;
    deleted?: string;
    at?: string;
  }>;
}) {
  await connection();
  await requireMember("owner");
  if (!databaseUrl()) return null;
  const q = await searchParams;
  const { db, close } = connect();
  try {
    const list = await adminGalleryList(db);
    const editing = Number(q.edit);
    const added = Number(q.added);
    const notice = q.saved
      ? "Saved — on the site from the next page load."
      : added
        ? `${added === 1 ? "1 photo" : `${added} photos`} added — hidden until you give ${added === 1 ? "it a caption" : "them captions"} and show ${added === 1 ? "it" : "them"}.`
        : q.replaced
          ? "The new photo is in place."
          : q.deleted
            ? "Deleted — it is off the gallery and the Home page."
            : null;
    // Drawn fresh after Save, Add, Replace or Delete (the “at” stamp), not after a ⠿ move or a star: they keep focus.
    return (
      <GalleryScreen
        key={q.at ?? "first"}
        initial={list}
        editing={Number.isInteger(editing) && editing > 0 ? editing : null}
        notice={notice}
        direct={blobMode()}
      />
    );
  } finally {
    await close();
  }
}
