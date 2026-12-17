import Link from "next/link";
import type { EnquiryRow } from "@/db/enquiries-admin-repo";
import type { EnquiryAnswers } from "@/lib/bespoke";
import {
  DETAIL_WORDS as W,
  detailRows,
  detailSubtitle,
  ENQUIRY_TAG,
  photosLabel,
  type EnquiryStatus,
} from "@/lib/admin/enquiries";
import { phoneForPeople } from "@/lib/phone";
import { CustomerDataCard } from "./customer-data-card";
import { WhatNext } from "./what-next";
import styles from "./enquiry.module.css";

/**
 * Enquiry detail (§9.10; desktop 936:8459, phone 1253:9642): the name and “Wedding · sent 4 hours ago”, WHAT THEY
 * ASKED FOR (every answer, the contact, Inspired by, Has ordered before, That day), IN THEIR WORDS, the photos, and
 * WHAT NEXT. Opening it changes nothing.
 */
export function EnquiryDetailScreen({
  row,
  pictures,
  inspired,
  orderedBefore,
  order,
  thatDay,
  now,
  today,
  deleteBlocked,
}: {
  /** Why Delete this customer is not offered yet (§9.17), or null. */
  deleteBlocked: string | null;
  row: EnquiryRow;
  pictures: { id: string; name: string; thumb: string; file: string }[];
  inspired: { caption: string; src: string | null } | null;
  orderedBefore: string[];
  order: string | null;
  thatDay: { booked: number; cap: number } | null;
  now: Date;
  today: string;
}) {
  const a = row.answers as Partial<EnquiryAnswers>;
  const first = row.name.trim().split(/\s+/)[0] ?? "";
  const phone = row.phone
    ? { href: `tel:${row.phone}`, text: phoneForPeople(row.phone) }
    : null;
  const words = a.anything?.trim();
  const notes = (a as { notes?: string }).notes?.trim();
  const pair = (label: string, value: React.ReactNode, key?: string) => (
    <div className={styles.pair} key={key ?? label}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
  return (
    <>
      <Link href="/admin/enquiries" className={styles.back}>
        ‹ Back to enquiries
      </Link>
      <div className={styles.head}>
        <h1 className={styles.title}>{row.name}</h1>
        {row.status !== "new" && (
          <span className={styles.tag}>
            {ENQUIRY_TAG[row.status as EnquiryStatus] ?? row.status}
          </span>
        )}
      </div>
      <p className={styles.subtitle}>
        {detailSubtitle(a.occasion, row.createdAt, now, row.withGaps)}
      </p>

      <div className={styles.columns}>
        <section className={styles.card} aria-labelledby="asked-h">
          <h2 id="asked-h" className={styles.label}>
            {W.asked}
          </h2>
          <dl className={styles.pairs}>
            {detailRows(a, today).map(([label, value]) =>
              label === "Date" && thatDay
                ? pair(
                    label,
                    <>
                      {value}
                      <span className={styles.meta}>
                        {W.thatDay(thatDay.booked, thatDay.cap)}
                      </span>
                    </>,
                  )
                : pair(label, value),
            )}
            {inspired &&
              pair(
                "Inspired by",
                <span className={styles.inspired}>
                  {inspired.src ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={inspired.src} alt="" width={40} height={40} />
                  ) : (
                    <span className={styles.thumbSlot} aria-hidden />
                  )}
                  {inspired.caption}
                </span>,
              )}
            {pair("Reference", row.reference)}
            {row.email &&
              pair(
                "Email",
                <>
                  <a href={`mailto:${row.email}`}>{row.email}</a>
                  {row.emailBouncedAt && (
                    <span className={styles.bounced}>E-mail bounced</span>
                  )}
                </>,
              )}
            {phone && pair("Phone", <a href={phone.href}>{phone.text}</a>)}
            {orderedBefore.length > 0 &&
              pair(
                W.orderedBefore,
                orderedBefore.map((n, i) => (
                  <span key={n}>
                    {i > 0 && " · "}
                    <Link href={`/admin/orders/${n}`} className={styles.ref}>
                      {n}
                    </Link>
                  </span>
                )),
              )}
          </dl>

          {words && (
            <>
              <h2 className={`${styles.label} ${styles.ruled}`}>{W.words}</h2>
              <p className={styles.words}>{words}</p>
            </>
          )}

          {notes && (
            <>
              <h2 className={`${styles.label} ${styles.ruled}`}>{W.notes}</h2>
              <p className={styles.words}>{notes}</p>
            </>
          )}

          {pictures.length > 0 && (
            <>
              <h2 className={`${styles.label} ${styles.spaced}`}>
                {photosLabel(pictures.length)}
              </h2>
              <ul className={styles.photos}>
                {pictures.map((p, i) => (
                  <li key={p.id}>
                    <a
                      href={p.file}
                      target="_blank"
                      rel="noopener"
                      className={styles.photo}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.thumb} alt={`Photo ${i + 1}: ${p.name}`} />
                    </a>
                    <a
                      href={p.file}
                      download={p.name.replace(/\.[^.]+$/, "") + ".jpg"}
                      className={styles.download}
                    >
                      Download<span className={styles.hidden}> {p.name}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <WhatNext
          reference={row.reference}
          version={row.version}
          status={row.status}
          back={row.statusBeforeClose}
          first={first}
          email={row.email}
          phone={phone}
          order={order}
        />
      </div>
      <CustomerDataCard
        reference={row.reference}
        name={row.name}
        hasEmail={Boolean(row.email)}
        blocked={deleteBlocked}
      />
    </>
  );
}
