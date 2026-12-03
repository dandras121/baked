import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { COMPLAINT_WORDS } from "@/lib/admin/complaints";
import type { EnquiryListRow } from "@/db/enquiries-admin-repo";
import {
  ageLabel,
  ENQUIRY_FILTERS,
  ENQUIRY_TAG,
  ENQUIRY_WORDS,
  rowLine,
  splitEarlier,
  type EnquiryFilter,
} from "@/lib/admin/enquiries";
import { PAGE } from "@/lib/admin/orders";
import styles from "./enquiries.module.css";

/**
 * Enquiries (§9.10; desktop 936:8383, phone 1251:9371): the title and “{2} waiting · oldest {4 hours} ago”, the
 * filters (not drawn: All · New · Replied · Ordered · Closed, and Possible spam while there is any), the note, the
 * rows — name, the answers' line, the age, the status, Open — New and Replied on top, Ordered and Closed under
 * “Earlier”; Show 20 more and “Showing {n} of {total}”. Opening one changes nothing.
 */
export function EnquiriesScreen({
  waiting,
  filter,
  shown,
  rows,
  total,
  spam,
  complaints,
  now,
  today,
}: {
  waiting: string;
  filter: EnquiryFilter;
  shown: number;
  rows: EnquiryListRow[];
  total: number;
  spam: number;
  /** Every complaint (§9.10): the link under the list, so a complaint whose e-mail was lost is still reachable. */
  complaints: number;
  now: Date;
  today: string;
}) {
  const href = (p: { filter?: EnquiryFilter; shown?: number }) => {
    const u = new URLSearchParams();
    const f = p.filter ?? filter;
    if (f !== "all") u.set("filter", f);
    if (p.shown && p.shown > PAGE) u.set("shown", String(p.shown));
    return `/admin/enquiries${u.size ? `?${u}` : ""}`;
  };
  const filters = ENQUIRY_FILTERS.filter(
    (f) => f.key !== "spam" || spam > 0 || filter === "spam",
  );
  const { top, earlier } = splitEarlier(rows, filter);
  const row = (r: EnquiryListRow) => {
    const line = rowLine(r.answers, today);
    const age = ageLabel(r.createdAt, now);
    const tag = ENQUIRY_TAG[r.status] ?? r.status;
    return (
      <li key={r.reference}>
        <Link
          href={`/admin/enquiries/${r.reference}`}
          className={styles.row}
          aria-label={[r.name, line, age, tag].filter(Boolean).join(", ")}
        >
          <span className={styles.who}>
            <span className={styles.name}>{r.name}</span>
            {line && <span className={styles.line}>{line}</span>}
          </span>
          <span className={styles.age}>{age}</span>
          <span className={styles.state}>
            <span
              className={`${styles.tag} ${r.status === "new" ? styles.on : ""}`}
            >
              {tag}
            </span>
          </span>
          <span className={styles.open} aria-hidden>
            Open
          </span>
        </Link>
      </li>
    );
  };
  return (
    <>
      <div className={styles.head}>
        <h1 className={styles.title}>Enquiries</h1>
        <p className={styles.subtitle}>{waiting}</p>
      </div>
      <nav className={styles.filters} aria-label="Show enquiries">
        {filters.map((f) => (
          <Link
            key={f.key}
            href={href({ filter: f.key, shown: PAGE })}
            scroll={false}
            className={styles.pill}
            aria-current={f.key === filter ? "page" : undefined}
          >
            {f.label}
          </Link>
        ))}
      </nav>
      <p className={styles.notice}>{ENQUIRY_WORDS.notice}</p>
      {rows.length === 0 ? (
        <p className={styles.empty}>
          {filter === "all" ? ENQUIRY_WORDS.emptyAll : ENQUIRY_WORDS.empty}
        </p>
      ) : (
        <>
          <ul className={styles.rows} aria-label="Enquiries">
            {top.map(row)}
          </ul>
          {earlier.length > 0 && (
            <>
              <h2 className={styles.earlier}>{ENQUIRY_WORDS.earlier}</h2>
              <ul className={styles.rows} aria-label={ENQUIRY_WORDS.earlier}>
                {earlier.map(row)}
              </ul>
            </>
          )}
          <div className={styles.more}>
            {rows.length < total && (
              <ButtonLink
                href={href({ shown: shown + PAGE })}
                scroll={false}
                variant="outline"
                className={styles.moreButton}
              >
                Show 20 more
              </ButtonLink>
            )}
            <p className={styles.showing} aria-live="polite">
              Showing {rows.length} of {total}
            </p>
          </div>
        </>
      )}
      <Link href="/admin/complaints" className={styles.complaints}>
        {COMPLAINT_WORDS.link(complaints)} →
      </Link>
    </>
  );
}
