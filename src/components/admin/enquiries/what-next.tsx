"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { Button, ButtonLink, buttonClasses } from "@/components/ui/button";
import { Overlay } from "@/components/ui/overlay";
import {
  moveEnquiryAction,
  type MoveResult,
} from "@/app/admin/(shell)/enquiries/[reference]/actions";
import type { EnquiryMove } from "@/db/enquiries-admin-repo";
import {
  DETAIL_WORDS as W,
  ENQUIRY_TAG,
  replyHref,
} from "@/lib/admin/enquiries";
import styles from "./enquiry.module.css";

/**
 * WHAT NEXT (§9.10, §7.3; 936:8459): Reply by email (her mail app; New → Replied) or the phone number when there is
 * no e-mail address, Turn into an order (Add an order, filled in), Close this enquiry (confirm) / Reopen, and Not spam
 * for possible spam. Once Ordered: “Turned into order BBL-…”.
 */
export function WhatNext({
  reference,
  version,
  status,
  back,
  first,
  email,
  phone,
  order,
}: {
  /** The order it was turned into (Ordered). */
  order: string | null;
  reference: string;
  version: number;
  status: string;
  /** What Reopen goes back to. */
  back: string | null;
  first: string;
  email: string | null;
  phone: { href: string; text: string } | null;
}) {
  const router = useRouter();
  const [closing, setClosing] = useState(false);
  const [busy, setBusy] = useState<EnquiryMove | null>(null);
  const [line, setLine] = useState<string | null>(null);

  async function move(m: EnquiryMove) {
    setBusy(m);
    setLine(null);
    let r: MoveResult;
    try {
      r = await moveEnquiryAction(reference, version, m);
    } catch {
      r = { kind: "failed" };
    }
    setBusy(null);
    if (r.kind === "signed-out") return router.push("/admin/sign-in");
    if (r.kind === "failed") return setLine(W.failed);
    if (r.kind === "conflict") setLine(r.line);
    if (m === "close") setClosing(false);
    router.refresh();
  }

  const open = status === "new" || status === "replied" || status === "ordered";
  return (
    <section className={styles.next} aria-labelledby="next-h">
      <h2 id="next-h" className={styles.label}>
        {W.next}
      </h2>
      {line && (
        <p className={styles.line} role="alert">
          {line}
        </p>
      )}
      {open && (
        <>
          {email ? (
            <a
              href={replyHref(email, reference)}
              className={buttonClasses({ variant: "solid", block: true })}
              data-pressable
              // Her mail app opens from the link; the enquiry becomes Replied (from New only).
              onClick={() => {
                if (status === "new") void move("replied");
              }}
            >
              {W.reply}
            </a>
          ) : phone ? (
            <a
              href={phone.href}
              className={buttonClasses({ variant: "solid", block: true })}
              data-pressable
              onClick={() => {
                if (status === "new") void move("replied");
              }}
            >
              {phone.text}
            </a>
          ) : null}
          <p className={styles.note}>
            {email ? W.replyNote(first, reference) : W.ringNote}
          </p>
          {status === "ordered" && order && (
            <p className={styles.state}>
              Turned into order{" "}
              <Link href={`/admin/orders/${order}`} className={styles.ref}>
                {order}
              </Link>
              .
            </p>
          )}
          {status !== "ordered" && (
            <>
              <ButtonLink
                href={`/admin/orders/new?from=${encodeURIComponent(reference)}`}
                variant="outline"
                block
              >
                {W.turn}
              </ButtonLink>
              <p className={styles.note}>{W.turnNote}</p>
              <hr className={styles.rule} />
              <Button variant="outline" block onClick={() => setClosing(true)}>
                {W.close}
              </Button>
              <p className={styles.note}>{W.closeNote}</p>
            </>
          )}
        </>
      )}
      {status === "closed" && (
        <>
          <p className={styles.state}>{W.closed}</p>
          <Button
            variant="outline"
            block
            busy={busy === "reopen"}
            onClick={() => move("reopen")}
          >
            {W.reopen}
          </Button>
          <p className={styles.note}>
            {W.reopenNote(ENQUIRY_TAG[(back ?? "new") as "new"] ?? "New")}
          </p>
        </>
      )}
      {status === "spam" && (
        <>
          <p className={styles.state}>{W.spamNote}</p>
          <Button
            block
            busy={busy === "not-spam"}
            onClick={() => move("not-spam")}
          >
            {W.notSpam}
          </Button>
          <p className={styles.note}>{W.notSpamNote}</p>
        </>
      )}
      <Overlay
        open={closing}
        onClose={() => setClosing(false)}
        title={W.closeTitle(first)}
        classNames={{ body: styles.dialogBody }}
      >
        <div className={styles.buttons}>
          <Button busy={busy === "close"} onClick={() => move("close")}>
            {W.closeIt}
          </Button>
          <Button variant="outline" onClick={() => setClosing(false)}>
            {W.keepIt}
          </Button>
        </div>
      </Overlay>
    </section>
  );
}
