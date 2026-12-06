import Link from "next/link";
import { DeleteCustomer } from "@/components/admin/customer-data/delete-customer";
import { ExportCustomer } from "@/components/admin/customer-data/export-customer";
import { ButtonLink } from "@/components/ui/button";
import type { ComplaintRow } from "@/db/complaints-admin-repo";
import {
  COMPLAINT_WORDS as W,
  complaintRowSide,
  sentLine,
} from "@/lib/admin/complaints";
import { photosLabel } from "@/lib/admin/enquiries";
import { PAGE } from "@/lib/admin/orders";
import { phoneForPeople } from "@/lib/phone";
import styles from "./complaints.module.css";
import photo from "./enquiry.module.css";

type ListRow = {
  reference: string;
  name: string;
  status: string;
  typed: string | null;
  order: string | null;
  createdAt: Date;
};

/** Complaints (§9.10; 1801:13318): every complaint, newest first; a row opens it. */
export function ComplaintsScreen({
  rows,
  total,
  shown,
  today,
}: {
  rows: ListRow[];
  total: number;
  shown: number;
  today: string;
}) {
  return (
    <>
      <Link href="/admin/enquiries" className={styles.back}>
        {W.backToEnquiries}
      </Link>
      <section className={styles.card} aria-labelledby="complaints-h">
        <p className={styles.eyebrow}>{W.listEyebrow(total)}</p>
        <h1 id="complaints-h" className={styles.title}>
          {W.title}
        </h1>
        {rows.length === 0 ? (
          <p className={styles.empty}>{W.empty}</p>
        ) : (
          <>
            <p className={styles.intro}>{W.intro}</p>
            <ul className={styles.rows} aria-label={W.title}>
              {rows.map((r) => {
                const side = complaintRowSide(
                  r.order,
                  r.typed,
                  r.createdAt,
                  today,
                );
                const spam = r.status === "spam";
                return (
                  <li key={r.reference}>
                    <Link
                      href={`/admin/complaints/${r.reference}`}
                      className={styles.row}
                      aria-label={[r.reference, r.name, spam && W.spam, side]
                        .filter(Boolean)
                        .join(", ")}
                    >
                      <span>
                        <span className={styles.ref}>
                          {r.reference} · {r.name}
                        </span>
                        {spam && <span className={styles.tag}>{W.spam}</span>}
                      </span>
                      <span className={styles.side}>{side}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className={styles.more}>
              {rows.length < total && (
                <ButtonLink
                  href={`/admin/complaints?shown=${shown + PAGE}`}
                  scroll={false}
                  variant="outline"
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
      </section>
    </>
  );
}

/** A complaint (§7.5, §9.10; 1801:13365), read-only: who, the order, when, what's wrong, what would help, pictures. */
export function ComplaintScreen({
  row,
  order,
  pictures,
  today,
  deleteBlocked,
}: {
  /** Why Delete this customer is not offered yet (§9.17), or null. */
  deleteBlocked: string | null;
  row: ComplaintRow;
  order: string | null;
  pictures: { id: string; name: string; thumb: string; file: string }[];
  today: string;
}) {
  return (
    <>
      <Link href="/admin/complaints" className={styles.back}>
        {W.back}
      </Link>
      <section className={styles.card} aria-labelledby="complaint-h">
        <p className={styles.eyebrow}>{W.eyebrow}</p>
        <h1 id="complaint-h" className={styles.title}>
          {row.reference}
        </h1>
        {row.status === "spam" && <p className={styles.note}>{W.spamNote}</p>}
        <dl className={styles.pairs}>
          <div className={styles.pair}>
            <dt>Name</dt>
            <dd>{row.name}</dd>
          </div>
          <div className={styles.pair}>
            <dt>Email</dt>
            <dd>
              <a href={`mailto:${row.email}`}>{row.email}</a>
            </dd>
          </div>
          <div className={styles.pair}>
            <dt>Order</dt>
            <dd>
              {order ? (
                <Link href={`/admin/orders/${order}`}>{order}</Link>
              ) : row.orderNumber ? (
                W.notMatched(row.orderNumber)
              ) : (
                W.noOrder
              )}
            </dd>
          </div>
          <div className={styles.pair}>
            <dt>Sent</dt>
            <dd>{sentLine(row.createdAt, today)}</dd>
          </div>
        </dl>
        <h2 className={styles.label}>{W.wrong}</h2>
        <p className={styles.text}>{row.body}</p>
        <h2 className={styles.label}>{W.help}</h2>
        <p className={styles.text}>{row.wanted ?? W.notChosen}</p>
        {pictures.length > 0 && (
          <>
            <h2 className={styles.label}>{photosLabel(pictures.length)}</h2>
            <ul className={photo.photos}>
              {pictures.map((p, i) => (
                <li key={p.id}>
                  <a
                    href={p.file}
                    target="_blank"
                    rel="noopener"
                    className={photo.photo}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.thumb} alt={`Photo ${i + 1}: ${p.name}`} />
                  </a>
                  <a
                    href={p.file}
                    download={p.name.replace(/\.[^.]+$/, "") + ".jpg"}
                    className={photo.download}
                  >
                    Download<span className={photo.hidden}> {p.name}</span>
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className={styles.dataButtons}>
          <ExportCustomer from={{ complaint: row.reference }} variant="solid" />
          <DeleteCustomer
            from={{ complaint: row.reference }}
            name={row.name}
            blocked={deleteBlocked}
            after="/admin/complaints"
          />
        </div>
      </section>
    </>
  );
}

/** A website message (§7.4, §8.3), read-only, kept 30 days. */
export function MessageScreen({
  row,
  today,
}: {
  row: {
    name: string;
    email: string;
    phone: string | null;
    message: string;
    page: string;
    createdAt: Date;
  };
  today: string;
}) {
  return (
    <>
      <Link href="/admin/enquiries" className={styles.back}>
        {W.backToEnquiries}
      </Link>
      <section className={styles.card} aria-labelledby="message-h">
        <p className={styles.eyebrow}>{W.messageEyebrow}</p>
        <h1 id="message-h" className={styles.title}>
          {row.name}
        </h1>
        <dl className={styles.pairs}>
          <div className={styles.pair}>
            <dt>Email</dt>
            <dd>
              <a href={`mailto:${row.email}`}>{row.email}</a>
            </dd>
          </div>
          <div className={styles.pair}>
            <dt>Phone</dt>
            <dd>
              {row.phone ? (
                <a href={`tel:${row.phone}`}>{phoneForPeople(row.phone)}</a>
              ) : (
                "Not given"
              )}
            </dd>
          </div>
          <div className={styles.pair}>
            <dt>Sent</dt>
            <dd>{sentLine(row.createdAt, today)}</dd>
          </div>
          <div className={styles.pair}>
            <dt>From the page</dt>
            <dd>{row.page}</dd>
          </div>
        </dl>
        <h2 className={styles.label}>Message</h2>
        <p className={styles.text}>{row.message}</p>
        <p className={`${styles.intro} ${styles.kept}`}>{W.messageKept}</p>
      </section>
    </>
  );
}
