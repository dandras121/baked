"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { checkNowAction } from "@/app/admin/(shell)/testimonials/actions";
import { Button } from "@/components/ui/button";
import type { AdminReview } from "@/db/reviews-repo";
import {
  BUSINESS_PROFILE_REVIEWS,
  isNew,
  reviewsHeader,
} from "@/lib/admin/reviews";
import { starGlyphs, starsLabel } from "@/lib/reviews";
import type { Connection } from "@/db/google-connection-repo";
import { ConnectBox } from "./connect-box";
import styles from "./reviews.module.css";

const PAGE = 20;
const NEW_TAB = <span className="visually-hidden"> (opens in a new tab)</span>;

/**
 * Google reviews (§9.12, Decided 2026-10-22; 1797:12951, phone 1797:13035), Owner, read-only: the counts, the score
 * and when Google was last asked, Check now (once a minute at most), where they come from, every review with text
 * newest first (“New” for a week) with Reply on Google →, and the line about reviews without text and reporting.
 */
export function ReviewsScreen({
  reviews,
  total,
  ratingTenths,
  checkedAt,
  problem,
  source,
  now,
  connection,
  connectable,
  google,
}: {
  reviews: AdminReview[];
  total: number | null;
  ratingTenths: number | null;
  checkedAt: Date | null;
  problem: string | null;
  source: "places" | "fixture" | null;
  now: Date;
  /** Linda's Google connection (Connect Google), or null. */
  connection: Connection | null;
  /** Connect Google is available here (the client id, or the simulated Google). */
  connectable: boolean;
  /** ?google= after coming back from Google. */
  google: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);

  const check = async () => {
    setBusy(true);
    setLine(null);
    const r = await checkNowAction();
    setBusy(false);
    if (r.kind === "done") router.refresh();
    else
      setLine(
        r.kind === "too-soon"
          ? "Checked a moment ago — try again in a minute."
          : r.kind === "off"
            ? "Not set up yet — there is nothing to check."
            : r.kind === "signed-out"
              ? "You are signed out — sign in again."
              : "Google did not answer — the reviews below are from the last check. Try again later.",
      );
  };

  return (
    <>
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>Google reviews</h1>
          <p className={styles.subtitle}>
            {reviewsHeader({
              total,
              withText: reviews.length,
              ratingTenths,
              checkedAt,
              now,
            })}
          </p>
        </div>
        <Button
          className={styles.check}
          busy={busy}
          busyLabel="Checking"
          onClick={() => void check()}
        >
          Check now
        </Button>
      </div>
      {(line ?? problem) && (
        <p className={styles.alert} role="alert">
          {line ?? problem}
        </p>
      )}
      <ConnectBox
        connection={connection}
        connectable={connectable}
        source={source}
        google={google}
      />

      {reviews.length === 0 ? (
        <p className={styles.empty}>No reviews with text yet.</p>
      ) : (
        <ol className={styles.list}>
          {reviews.slice(0, shown).map((r) => (
            <li key={r.id} className={styles.review}>
              <p className={styles.quote}>“{r.text}”</p>
              <p className={styles.who}>
                <span className={styles.name}>{r.name}</span>{" "}
                <span className={styles.meta}>
                  <span aria-hidden>{starGlyphs(r.stars)}</span>
                  <span className="visually-hidden">
                    {starsLabel(r.stars)}
                  </span>{" "}
                  · {r.month}
                </span>
              </p>
              {isNew(r.createdAt, now) && (
                <span className={styles.new}>New</span>
              )}
              <a
                className={styles.reply}
                href={BUSINESS_PROFILE_REVIEWS}
                target="_blank"
                rel="noopener"
                aria-label={`Reply on Google to ${r.name} (opens in a new tab)`}
              >
                Reply on Google →
              </a>
            </li>
          ))}
        </ol>
      )}
      {shown < reviews.length && (
        <div className={styles.more}>
          <Button variant="outline" onClick={() => setShown((n) => n + PAGE)}>
            Show 20 more
          </Button>
          <span className={styles.meta}>
            {shown} of {reviews.length} shown
          </span>
        </div>
      )}
      <p className={styles.foot}>
        Reviews without text count in the score but are not shown. A fake or
        abusive review?{" "}
        <a
          className={styles.link}
          href={BUSINESS_PROFILE_REVIEWS}
          target="_blank"
          rel="noopener"
        >
          Report a review on Google →{NEW_TAB}
        </a>
        . Once Google removes it, it disappears here at the next check.
      </p>
    </>
  );
}
