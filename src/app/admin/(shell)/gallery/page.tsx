import type { Metadata } from "next";
import { connection } from "next/server";
import { GalleryScreen } from "@/components/admin/gallery/gallery-screen";
import { adminGalleryList } from "@/db/admin-gallery-repo";
import { connect, databaseUrl } from "@/db/client";
import { requireMember } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Gallery" };
export const instant = false;

// Gallery (§9.18; 1633:11774, phone 1640:11889) — Owner only.
export default async function Page() {
  await connection();
  await requireMember("owner");
  if (!databaseUrl()) return null;
  const { db, close } = connect();
  try {
    const list = await adminGalleryList(db);
    // Drawn fresh when a photo changed, not when only an order did: a saved move keeps its focus.
    const key = JSON.stringify(
      list.map((p) => [p.id, p.caption, p.showing, p.imagePath]).sort(),
    );
    return <GalleryScreen key={key} initial={list} />;
  } finally {
    await close();
  }
}
