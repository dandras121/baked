import { DeleteCustomer } from "@/components/admin/customer-data/delete-customer";
import { allergyShown } from "@/lib/retention";
import { ExportCustomer } from "@/components/admin/customer-data/export-customer";
import { isDeletedCustomer } from "@/lib/admin/delete-customer";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { HandOver, NobodyWasIn } from "@/components/admin/today/row-actions";
import type { OrderDetail } from "@/db/order-detail-repo";
import { STATUS_TAG } from "@/lib/admin/orders";
import {
  attemptLine,
  cakeLine,
  changeNote,
  dayMonth,
  detailSubtitle,
  historyWhen,
  marketingLine,
  moneyLines,
  refundToday,
  shortReference,
  stripeHref,
  windowLabel,
} from "@/lib/admin/order-detail";
import { nobodyCopy } from "@/lib/admin/today";
import { formatAdminTime, formatLongDate, londonDate } from "@/lib/london-time";
import { formatAdminMoney } from "@/lib/money";
import { phoneForPeople } from "@/lib/phone";
import { splitLine } from "@/lib/admin/cancel";
import { handBackNote } from "@/lib/admin/hand-money";
import type { AdminCancelQuote } from "@/db/admin-cancel-repo";
import { CancelOrder } from "./cancel-order";
import { CollectionTime } from "./collection-time";
import {
  CancelWaiting,
  DeliveredAfterAll,
  RecordTheirChoice,
} from "./missed-actions";
import { CopyOrderLink } from "./copy-link";
import { HandMoney, RemoveHandLine } from "./hand-money";
import { LinkActions } from "./link-actions";
import { PrintOrder } from "./print-order";
import { SendPayLink } from "./send-pay-link";
import styles from "./order.module.css";

/**
 * Order detail (§9.5; desktop 936:8285 + collection fragment 1607:10904, phone 948:8816). 8.4b: every block, the
 * Collection time field, Mark handed over / Undo, Nobody was in, Message the customer, Copy the order link, Refund in
 * Stripe and HISTORY. Cancel (8.4c), Change (8.6), payments (8.7), Print the order (9.9a); the data buttons come later.
 */
export function OrderDetailScreen({
  d,
  owner,
  today,
  back,
  feePence,
  closedTomorrow,
  stripeLive,
  kitchen,
  cancelQuote,
  saved = false,
  payAtStart = null,
  handBackPence = 0,
  redeliveryDue = null,
  sketches = [],
  waiting = null,
  enquiry = null,
  deleteBlocked,
}: {
  /** Delete this customer (§9.17, Owner): why it is not offered yet, null when it is; absent for a deleted customer. */
  deleteBlocked?: string | null;
  /** The enquiry it was turned from (§9.6), Owner only. */
  enquiry?: string | null;
  /** A change waiting for its difference (§9.7). */
  waiting?: { pence: number; sentOn: string | null } | null;
  /** Add a sketch or photo (§9.6): signed links; never shown to the customer. */
  sketches?: { id: string; name: string; thumb: string; file: string }[];
  /** Just added by hand (§9.6): “Order saved”. */
  saved?: boolean;
  /** Save and send a payment link (§9.6), or Record their choice's Redelivery link (§9.8): the dialog opens on arrival. */
  payAtStart?: "link" | "redelivery" | null;
  /** The Redelivery link Record their choice can send now (§9.8). */
  redeliveryDue?: { feePence: number } | null;
  /** The by-hand part still to give back (§9.5): Record a refund given back while > 0. */
  handBackPence?: number;
  d: OrderDetail;
  kitchen: string;
  /** Owner, confirmed orders: what Cancel the order proposes (§9.5). */
  cancelQuote: AdminCancelQuote | null;
  owner: boolean;
  today: string;
  back: { href: string; label: string };
  feePence: number;
  closedTomorrow: boolean;
  stripeLive: boolean;
}) {
  const o = d.order;
  // A deleted customer (§9.17): the order is the tax record only — no contact rows, links or data buttons.
  const gone = isDeletedCustomer(o);
  const date = String(o.date);
  const first = o.customerName.trim().split(/\s+/)[0] ?? "";
  const live = o.status === "confirmed" || o.status === "completed";
  const latest = d.attempts.at(-1) ?? null;
  const attemptDay = latest ? String(latest.day) : date;
  const canNobody =
    o.handover === "delivery" &&
    o.status === "confirmed" &&
    (latest?.outcome ?? "none") === "none" &&
    attemptDay <= today;
  const canHandOver = o.status === "confirmed" && date <= today;
  // After Nobody was in (§9.5): the attempt it was recorded on, while no later attempt has an outcome of its own.
  const missedT = [...d.attempts]
    .reverse()
    .find((a) => a.outcome === "nobody-in");
  const missedNext =
    missedT && d.attempts.find((a) => a.attempt === missedT.attempt + 1);
  const missed =
    o.status === "confirmed" &&
    missedT &&
    (!missedNext || missedNext.outcome === "none")
      ? { t: missedT, next: missedNext ?? null }
      : null;
  const fee = (p: number) => formatAdminMoney(p, "label");

  // Payments by kind and day, for MONEY and the subtitle.
  const payments = [
    ...(o.amountReceivedPence > 0
      ? [
          {
            kind: "checkout" as const,
            pence: o.amountReceivedPence,
            on: londonDate(o.confirmedAt),
            how: "Stripe" as const,
            pi: o.paymentIntentId,
          },
        ]
      : []),
    ...d.changes
      .filter((c) => c.paidPence > 0)
      .map((c) => ({
        kind: "change" as const,
        pence: c.paidPence,
        on: londonDate(c.createdAt),
        how: "Stripe" as const,
        pi: c.paymentIntentId,
      })),
    // A paid Redelivery link is the attempt's fee (shown with Nobody was in), never the cake's money (§10.6).
    ...d.links
      .filter((l) => l.paidPence > 0 && l.purpose !== "redelivery")
      .map((l) => ({
        kind: "link" as const,
        pence: l.paidPence,
        on: londonDate(l.paidAt ?? l.createdAt),
        how: "Stripe" as const,
        pi: l.paymentIntentId,
      })),
    ...d.hand
      .filter((h) => h.kind === "payment")
      .map((h) => ({
        kind: "hand" as const,
        pence: h.amountPence,
        on: String(h.paidOn),
        how:
          h.method === "cash" ? ("Cash" as const) : ("Bank transfer" as const),
        pi: null,
        hand: { id: h.id, method: h.method },
      })),
  ].sort((a, b) => a.on.localeCompare(b.on));
  const last = payments.at(-1) ?? null;
  const lines = moneyLines({
    totalPence: o.totalPence,
    payments,
    refunds: d.refunds.map((r) => ({
      pence: r.amountPence,
      on: londonDate(r.createdAt),
      status: r.status,
      kind: r.kind,
    })),
    handRefunds: d.hand
      .filter((h) => h.kind === "refund")
      .map((h) => ({
        pence: h.amountPence,
        on: String(h.paidOn),
        how: h.method === "cash" ? "Cash" : "Bank transfer",
      })),
    openLinks: d.links
      .filter((l) => l.status === "open")
      .map((l) => ({
        purpose: l.purpose,
        pence: l.amountPence,
        sentOn: String(l.sentOn),
        link: { id: l.id, token: l.token, waiting: !!l.changeId },
      })),
    stillToPayPence: d.money.stillToPayPence,
  });
  const cards = payments.map((p) => p.pi).filter((x): x is string => !!x);
  const refund = refundToday({
    earliest: String(o.earliestDate),
    date,
    today,
    // Net paid less goodwill and dispute refunds (§10.6).
    basisPence: Math.max(
      0,
      d.money.netPaidPence -
        d.refunds
          .filter(
            (r) =>
              (r.kind === "goodwill" || r.kind === "dispute") &&
              r.status !== "failed",
          )
          .reduce((n, r) => n + r.amountPence, 0),
    ),
  });
  const cancelled = o.cancellation as {
    cancelledOn: string;
    cardPence: number;
    handPence: number;
  } | null;
  const phone = o.phoneE164 ? phoneForPeople(o.phoneE164) : o.phone;
  const tag = STATUS_TAG[o.status] ?? o.status;
  const where = [o.address, [o.town, o.postcode].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");

  const row = (
    label: string,
    value: React.ReactNode,
    key?: string | number,
  ) => (
    <div className={styles.pair} key={key}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );

  return (
    <>
      <Link
        href={back.href}
        className={`${styles.back} ${owner ? "" : styles.backAlways}`}
      >
        ‹ {back.label}
      </Link>
      <div className={styles.head}>
        <h1 className={styles.title}>{o.number}</h1>
        <span
          className={`${styles.tag} ${o.status === "cancelled" ? styles.cancelled : ""}`}
        >
          {tag}
        </span>
      </div>
      {saved && (
        <p className={styles.saved} role="status">
          Order saved. The confirmation e-mail is on its way to {o.email}.
        </p>
      )}
      <p className={styles.subtitle}>
        {detailSubtitle({
          name: o.customerName,
          status: o.status,
          owner,
          totalPence: o.totalPence,
          netPaidPence: d.money.netPaidPence,
          last: last && { how: last.how, on: last.on },
        })}
      </p>
      {enquiry && (
        <p className={styles.fromEnquiry}>
          From enquiry{" "}
          <Link href={`/admin/enquiries/${enquiry}`}>{enquiry}</Link>
        </p>
      )}

      <div className={styles.columns}>
        <div className={styles.main}>
          <section
            className={`${styles.section} ${styles.cakes}`}
            aria-labelledby="cakes-h"
          >
            <h2 id="cakes-h" className={styles.label}>
              The cakes
            </h2>
            {d.lines.map((l) => (
              <div key={l.id} className={styles.cake}>
                <h3 className={styles.cakeName}>{l.name}</h3>
                <p className={styles.line}>{cakeLine(l)}</p>
                <p className={styles.line}>{l.allergenText}</p>
              </div>
            ))}
          </section>

          <section
            className={`${styles.section} ${styles.where}`}
            aria-labelledby="where-h"
          >
            <h2 id="where-h" className={styles.label}>
              Where and when
            </h2>
            <dl className={styles.pairs}>
              {row("Date", formatLongDate(date, today))}
              {o.handover === "delivery" ? (
                <>
                  {row("Window", windowLabel(o.deliveryWindow))}
                  {!gone && row("Delivery", where)}
                </>
              ) : (
                <>
                  {row("Collection", `From ${kitchen}`)}
                  <div className={styles.pair}>
                    <dt>
                      <label htmlFor="collection-time">Collection time</label>
                    </dt>
                    <dd>
                      {live ? (
                        <CollectionTime
                          orderId={o.id}
                          initial={o.collectionTime}
                          first={first}
                        />
                      ) : (
                        o.collectionTime || "Agreed with Linda"
                      )}
                    </dd>
                  </div>
                </>
              )}
              {d.attempts.map((a, i) => {
                const text = attemptLine(
                  {
                    ...a,
                    day: String(a.day),
                    collectDay: a.collectDay && String(a.collectDay),
                  },
                  d.attempts[i + 1]
                    ? {
                        day: String(d.attempts[i + 1].day),
                        deliveryWindow: d.attempts[i + 1].deliveryWindow,
                      }
                    : null,
                  owner,
                );
                return text ? row("Attempt", text, a.id) : null;
              })}
              {!gone &&
                row(
                  "Phone",
                  <a href={`tel:${o.phoneE164 ?? o.phone}`}>{phone}</a>,
                )}
              {!gone &&
                row(
                  "Email",
                  o.emailBouncedAt ? (
                    <>
                      {o.email}
                      <span className={styles.bounced}>
                        E-mail bounced
                        {owner && (
                          <span className={styles.fixLink}>
                            {" · "}
                            <Link href="/admin/emails">Fix and send</Link>
                          </span>
                        )}
                      </span>
                    </>
                  ) : (
                    o.email
                  ),
                )}
              {owner && row("Marketing", marketingLine(o.consents))}
              {o.cakeFor && row("For", o.cakeFor)}
            </dl>
          </section>

          {sketches.length > 0 && (
            <section
              className={`${styles.section} ${styles.cakes}`}
              aria-labelledby="sketches-h"
            >
              <h2 id="sketches-h" className={styles.label}>
                Sketches and photos
              </h2>
              <ul className={styles.sketches}>
                {sketches.map((p) => (
                  <li key={p.id}>
                    <a
                      href={p.file}
                      target="_blank"
                      rel="noopener"
                      className={styles.sketch}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.thumb}
                        alt={`Sketch: ${p.name}`}
                        width={96}
                        height={96}
                      />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {allergyShown(o) && (
            <section
              className={`${styles.allergy}`}
              aria-labelledby="allergy-h"
            >
              <h2 id="allergy-h" className={styles.allergyLabel}>
                Allergy note
              </h2>
              <p>{allergyShown(o)}</p>
            </section>
          )}

          {owner && (
            <section
              className={`${styles.section} ${styles.money}`}
              aria-labelledby="money-h"
            >
              <h2 id="money-h" className={styles.label}>
                Money
              </h2>
              <p className={styles.total}>
                {formatAdminMoney(o.totalPence, "breakdown")}
              </p>
              <dl className={styles.pairs}>
                {d.lines.map((l) =>
                  row(
                    o.kind === "manual" ? "The cake" : l.name,
                    formatAdminMoney(l.pricePence, "breakdown"),
                    l.id,
                  ),
                )}
                {cancelled &&
                  row(
                    "Cancelled",
                    `${dayMonth(cancelled.cancelledOn)} · ${splitLine({ card: cancelled.cardPence, hand: cancelled.handPence })}`,
                    "cancelled",
                  )}
                {o.deliveryChargePence > 0 &&
                  row(
                    "Delivery",
                    formatAdminMoney(o.deliveryChargePence, "breakdown"),
                  )}
                {lines.map((l, i) =>
                  row(
                    l.label,
                    <>
                      {l.value}
                      {l.reference && (
                        <>
                          {" · "}
                          <a
                            href={stripeHref({
                              number: o.number,
                              cardPayments: [l.reference],
                              live: stripeLive,
                            })}
                            target="_blank"
                            rel="noopener"
                            className={styles.ref}
                          >
                            {shortReference(l.reference)}
                          </a>
                        </>
                      )}
                      {l.remove &&
                        o.status !== "cancelled" &&
                        o.status !== "refunded" && (
                          <RemoveHandLine
                            lineId={l.remove.id}
                            pence={l.remove.pence}
                            method={l.remove.method}
                            on={l.remove.on}
                          />
                        )}
                      {l.link && (
                        <LinkActions
                          linkId={l.link.id}
                          token={l.link.token}
                          first={first}
                          waiting={l.link.waiting}
                        />
                      )}
                    </>,
                    `p${i}`,
                  ),
                )}
              </dl>
            </section>
          )}

          {(d.messages.length > 0 || d.complaints.length > 0) && (
            <section
              className={`${styles.section} ${styles.messages}`}
              aria-labelledby="messages-h"
            >
              <h2 id="messages-h" className={styles.label}>
                Messages
              </h2>
              <ul className={styles.list}>
                {d.messages.map((m) => (
                  <li key={`m${m.id}`}>
                    <span className={styles.when}>
                      {historyWhen(m.createdAt, formatAdminTime(m.createdAt))} ·
                      Message Linda
                    </span>
                    <p>{m.body}</p>
                  </li>
                ))}
                {d.complaints.map((c) => (
                  <li key={`c${c.id}`}>
                    <span className={styles.when}>
                      {historyWhen(c.createdAt, formatAdminTime(c.createdAt))} ·
                      <Link
                        href={`/admin/complaints/${c.reference}`}
                        className={styles.complaintLink}
                      >
                        Complaint {c.reference}
                      </Link>
                    </span>
                    <p>{c.body}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section
            className={`${styles.section} ${styles.history}`}
            aria-labelledby="history-h"
          >
            <h2 id="history-h" className={styles.label}>
              History
            </h2>
            <ul className={styles.list}>
              {/* A manual order's own line (“Added the order by hand”, with who) is in HISTORY already. */}
              {o.kind !== "manual" && (
                <li>
                  <span className={styles.when}>
                    {historyWhen(o.confirmedAt, formatAdminTime(o.confirmedAt))}
                  </span>{" "}
                  Booked on the website
                </li>
              )}
              {d.history.map((h) => (
                <li key={h.id}>
                  <span className={styles.when}>
                    {historyWhen(h.at, formatAdminTime(h.at))}
                  </span>{" "}
                  {h.byName} · {h.what}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className={styles.side} aria-labelledby="actions-h">
          <h2 id="actions-h" className={`${styles.label} ${styles.deskLabel}`}>
            Actions
          </h2>
          <div className={styles.buttons}>
            {(canHandOver || o.status === "completed") && (
              <HandOver
                orderId={o.id}
                className={styles.button}
                done={
                  o.status === "completed" && o.handedOverAt
                    ? `Handed over ${dayMonth(londonDate(o.handedOverAt))} ${formatAdminTime(o.handedOverAt)}`
                    : null
                }
                undoable={
                  o.status === "completed" &&
                  !!o.handedOverAt &&
                  londonDate(o.handedOverAt) === today
                }
              />
            )}
            {canNobody && (
              <NobodyWasIn
                orderId={o.id}
                button={styles.button}
                copy={nobodyCopy({
                  name: o.customerName,
                  address: o.address,
                  town: o.town,
                  window: latest?.deliveryWindow ?? o.deliveryWindow,
                  feePence,
                  owner,
                  redeliver: (latest?.attempt ?? 1) === 1 && !closedTomorrow,
                })}
              />
            )}
            {missed && (
              <DeliveredAfterAll
                orderId={o.id}
                version={o.version}
                first={first}
                className={styles.button}
                feeLine={
                  missed.t.feePaidPence > 0
                    ? owner
                      ? `Their ${fee(missed.t.feePaidPence)} redelivery fee goes back to the card.`
                      : `Their ${fee(missed.t.feePaidPence)} redelivery fee is flagged for the owner to refund.`
                    : null
                }
              />
            )}
            {missed && owner && (
              <RecordTheirChoice
                orderId={o.id}
                number={o.number}
                feeToAsk={missed.t.feePaidPence > 0 ? null : fee(feePence)}
                version={o.version}
                first={first}
                today={today}
                className={styles.button}
                current={
                  missed.t.choice === "collect" && missed.t.collectDay
                    ? `collect ${dayMonth(String(missed.t.collectDay))}`
                    : missed.t.choice === "redeliver" && missed.next
                      ? `redeliver ${dayMonth(String(missed.next.day))}`
                      : null
                }
                feeLine={
                  missed.t.choice === "redeliver" && missed.t.feePaidPence > 0
                    ? `Their ${fee(missed.t.feePaidPence)} redelivery fee goes back to the card.`
                    : null
                }
              />
            )}
            {waiting && (
              <div className={styles.waiting}>
                <p>
                  Change waiting for{" "}
                  {formatAdminMoney(waiting.pence, "breakdown")}
                  {waiting.sentOn
                    ? ` — link sent ${dayMonth(waiting.sentOn)}`
                    : ""}
                </p>
                {owner && (
                  <CancelWaiting
                    orderId={o.id}
                    first={first}
                    className={styles.button}
                  />
                )}
              </div>
            )}
            {o.status === "confirmed" && !waiting && (
              <ButtonLink
                href={`/admin/orders/${o.number}/change`}
                variant="outline"
                className={styles.button}
              >
                {o.kind === "manual" ? "Edit the order" : "Change the order"}
              </ButtonLink>
            )}
            {owner &&
              (o.status === "confirmed" || o.status === "completed") &&
              (d.money.stillToPayPence > 0 ||
                (payAtStart === "redelivery" && redeliveryDue)) && (
                <SendPayLink
                  key={payAtStart ?? "none"}
                  redelivery={
                    payAtStart === "redelivery" ? redeliveryDue : null
                  }
                  orderId={o.id}
                  number={o.number}
                  name={o.customerName}
                  money={{
                    totalPence: o.totalPence,
                    paidPence: d.money.netPaidPence,
                    stillToPayPence: d.money.stillToPayPence,
                  }}
                  className={styles.button}
                  openAtStart={
                    payAtStart === "link" ||
                    (payAtStart === "redelivery" && !!redeliveryDue)
                  }
                />
              )}
            {owner &&
              (o.status === "confirmed" || o.status === "completed") &&
              d.money.stillToPayPence > 0 && (
                <HandMoney
                  kind="payment"
                  orderId={o.id}
                  eyebrow={`${o.number} · ${o.customerName}`}
                  maxPence={d.money.stillToPayPence}
                  today={today}
                  className={styles.button}
                />
              )}
            {owner && handBackPence > 0 && (
              <HandMoney
                kind="refund"
                orderId={o.id}
                eyebrow={`${o.number} · ${o.customerName}${o.status === "cancelled" ? " · Cancelled" : o.status === "refunded" ? " · Refunded" : ""}`}
                maxPence={handBackPence}
                today={today}
                refundNote={handBackNote(
                  o.status === "cancelled" || o.status === "refunded",
                  handBackPence,
                )}
                className={styles.button}
              />
            )}
            {!gone && (
              <>
                <ButtonLink
                  href={`mailto:${o.email}?subject=${encodeURIComponent(`Your order ${o.number}`)}`}
                  variant="outline"
                  className={styles.button}
                >
                  Message the customer
                </ButtonLink>
                <CopyOrderLink
                  path={`/my-order/${o.token}`}
                  className={styles.button}
                />
              </>
            )}
            {owner && (
              <ButtonLink
                href={stripeHref({
                  number: o.number,
                  cardPayments: cards,
                  live: stripeLive,
                })}
                external
                variant="outline"
                className={styles.button}
              >
                Refund in Stripe
              </ButtonLink>
            )}
            {owner && cancelQuote && o.status === "confirmed" && (
              <CancelOrder
                orderId={o.id}
                version={o.version}
                number={o.number}
                first={first}
                quote={cancelQuote}
                className={styles.button}
              />
            )}
          </div>
          {owner && live && (
            <div className={styles.refund}>
              <p className={styles.refundLine}>{refund.line}</p>
              <p className={styles.note}>{refund.why}</p>
            </div>
          )}
          <div className={`${styles.buttons} ${styles.printButton}`}>
            <PrintOrder className={styles.button}>
              {/* One A4 page for the kitchen (§9.17): no money, no buttons. */}
              <h1 className={styles.printTitle}>{o.number}</h1>
              <dl className={`${styles.pairs} ${styles.printPairs}`}>
                {row("Date", formatLongDate(date, today))}
                {o.handover === "delivery"
                  ? row("Window", windowLabel(o.deliveryWindow))
                  : row("Collection", o.collectionTime || "Time to agree")}
                {row("Name", o.customerName)}
                {row("Phone", phone)}
                {row(
                  o.handover === "delivery" ? "Address" : "From",
                  o.handover === "delivery" ? where : kitchen,
                )}
                {o.cakeFor && row("For", o.cakeFor)}
              </dl>
              {d.lines.map((l) => (
                <div key={l.id} className={styles.printCake}>
                  <h2 className={styles.cakeName}>{l.name}</h2>
                  <p className={styles.line}>{l.sizeLine}</p>
                  {l.flavour && <p className={styles.line}>{l.flavour}</p>}
                  {l.options && <p className={styles.line}>{l.options}</p>}
                  {l.message !== null && (
                    <p className={styles.line}>
                      {l.message.trim()
                        ? `Inscription: “${l.message.trim()}”`
                        : "No message"}
                    </p>
                  )}
                  <p className={styles.line}>{l.allergenText}</p>
                </div>
              ))}
              {allergyShown(o) && (
                <div className={styles.allergy}>
                  <h2 className={styles.allergyLabel}>Allergy note</h2>
                  <p>{allergyShown(o)}</p>
                </div>
              )}
            </PrintOrder>
          </div>
          <hr className={styles.rule} />
          {live && !gone && (
            <p className={styles.note}>
              {changeNote({ kind: o.kind, name: o.customerName, date, today })}
            </p>
          )}
          {owner && (
            <p className={styles.note}>
              Refund in Stripe opens this order’s payments in Stripe. A refund
              shows here once Stripe confirms it. Cancelling the order refunds
              automatically.
            </p>
          )}
          {owner && !gone && (
            <section
              className={styles.theirData}
              aria-labelledby="their-data-h"
            >
              <hr className={styles.rule} />
              <h2 id="their-data-h" className={styles.label}>
                Their data
              </h2>
              <div className={styles.buttons}>
                <ExportCustomer
                  from={{ order: o.number }}
                  className={styles.button}
                />
                <DeleteCustomer
                  from={{ order: o.number }}
                  name={o.customerName}
                  blocked={deleteBlocked ?? null}
                  block
                  className={styles.deleteWrap}
                />
              </div>
              <p className={styles.note}>
                Export gives the customer everything I hold. Delete is permanent
                and keeps only what tax law requires.
              </p>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
