"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { reorderFaqAction } from "@/app/admin/(shell)/content/actions";
import { useReorder } from "@/components/admin/use-reorder";
import type { AdminFaq } from "@/db/admin-faq-repo";
import { FAQ_CATEGORIES, type FaqCategory } from "@/lib/faq";
import type { PagePhoto } from "@/lib/page-photos";
import type { BlobMode } from "@/lib/storage";
import { PagePhotoRow } from "./page-photo-row";
import styles from "./content.module.css";

export type LegalRow = { slug: string; title: string; updated: string | null };
export type PhotoRow = {
  slot: string;
  label: string;
  aspect: number;
  photo: PagePhoto | null;
};

const Grip = () => (
  <svg viewBox="0 0 8 14" width="8" height="14" aria-hidden>
    {[1, 7].flatMap((x) =>
      [1, 7, 13].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.3" />),
    )}
  </svg>
);

/** One category's questions: ⠿ drag or the arrow keys reorder them; saved shortly after the last move. */
function Category({
  category,
  label,
  initial,
  onSaid,
}: {
  category: FaqCategory;
  label: string;
  initial: AdminFaq[];
  onSaid: (line: string | null, said?: string) => void;
}) {
  const [list, setList] = useState(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const change = (next: AdminFaq[]) => {
    const before = list;
    setList(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const r = await reorderFaqAction(
        category,
        next.map((q) => q.id),
      );
      if (r.kind === "saved") onSaid(null, "Order saved.");
      else {
        setList(before);
        onSaid(
          r.kind === "signed-out"
            ? "You are signed out — sign in again. Nothing was moved."
            : r.kind === "changed"
              ? "The list had changed — reload the page. Nothing was moved."
              : "Nothing was moved — please try again.",
        );
      }
    }, 500);
  };
  const order = useReorder(list, change, (q) => q.question);
  const headingId = `faq-${category}`;
  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.category}>
        {label}
      </h3>
      <ol className={styles.rows}>
        {list.map((q, i) => (
          <li key={q.id} ref={order.row(i)} className={styles.row}>
            {list.length > 1 && (
              <button
                type="button"
                id={`faq-handle-${q.id}`}
                className={styles.handle}
                {...order.handle(i, () => `faq-handle-${q.id}`)}
              >
                <Grip />
              </button>
            )}
            <span className={styles.name}>{q.question}</span>
            <Link
              href={`/admin/content/faq/${q.id}`}
              className={styles.edit}
              aria-label={`Edit “${q.question}”`}
            >
              Edit
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * Content (§9.12; 942:8671, phone 1253:9555), Owner: the FAQ under its category headings (⠿ per row), Add a question,
 * and the legal pages with their “updated” dates. The hero row stays hidden until the slides are designed (Decided
 * 2026-10-17); the page photos (Bohoka 2026-11-30: the two About Linda photos) with Replace, focal point and description.
 */
export function ContentScreen({
  faq,
  legal,
  photos,
  direct,
  notice,
}: {
  faq: AdminFaq[];
  legal: LegalRow[];
  photos: PhotoRow[];
  direct: BlobMode;
  notice: string | null;
}) {
  const [line, setLine] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  return (
    <>
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>Content</h1>
          <p className={styles.subtitle}>
            {faq.length} {faq.length === 1 ? "question" : "questions"} ·{" "}
            {legal.length} policy pages · {photos.length} page photos
          </p>
        </div>
        <Link href="/admin/content/faq/new" className={styles.add}>
          Add a question
        </Link>
      </div>
      {notice && !line && (
        <p className={styles.saved} role="status">
          {notice}
        </p>
      )}
      {line && (
        <p className={styles.alert} role="alert">
          {line}
        </p>
      )}
      <p className="visually-hidden" role="status">
        {said}
      </p>

      <h2 className={styles.section}>FAQ</h2>
      {FAQ_CATEGORIES.map((c) => {
        const items = faq.filter((q) => q.category === c.key);
        return items.length ? (
          <Category
            key={c.key}
            category={c.key}
            label={c.label}
            initial={items}
            onSaid={(l, s) => {
              setLine(l);
              if (s) setSaid(s);
            }}
          />
        ) : null;
      })}

      <h2 className={styles.section}>Page copy</h2>
      <ul className={styles.rows}>
        {legal.map((p) => (
          <li key={p.slug} className={`${styles.row} ${styles.noHandle}`}>
            <span className={styles.name}>{p.title}</span>
            <span className={styles.meta}>
              {p.updated ? `updated ${p.updated}` : "not written yet"}
            </span>
            <Link
              href={`/admin/content/legal/${p.slug}`}
              className={styles.edit}
              aria-label={`Edit ${p.title}`}
            >
              Edit
            </Link>
          </li>
        ))}
      </ul>

      <h2 className={styles.section}>Page photos</h2>
      <p className={styles.hint}>
        Replacing a photo here changes it on the site straight away.
      </p>
      <ul className={styles.photoRows}>
        {photos.map((p) => (
          <PagePhotoRow
            key={p.slot}
            slot={p.slot}
            label={p.label}
            aspect={p.aspect}
            initial={p.photo}
            direct={direct}
          />
        ))}
      </ul>
    </>
  );
}
