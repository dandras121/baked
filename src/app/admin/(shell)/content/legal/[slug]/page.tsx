import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import styles from "@/components/admin/admin-pages.module.css";
import { requireMember } from "@/lib/admin/session";
import { LEGAL_SEED } from "@/lib/legal-seed";

export const metadata: Metadata = { title: "Page copy" };
export const instant = false;

// The legal page editor (§9.12) comes with slice 9.4b; until then its place says so.
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await connection();
  await requireMember("owner");
  const { slug } = await params;
  const page = LEGAL_SEED.find((p) => p.slug === slug);
  if (!page) notFound();
  return (
    <>
      <Link href="/admin/content">‹ Back to content</Link>
      <h1 className={styles.title}>{page.title}</h1>
      <p className={styles.soon}>This editor is built in slice 9.4b.</p>
    </>
  );
}
