"use client";

import { useState } from "react";
import { sendAgainAction } from "@/app/admin/(shell)/emails/actions";
import { Button } from "@/components/ui/button";
import { Overlay } from "@/components/ui/overlay";
import type { LogRow } from "@/db/email-log-repo";
import { LOG_PAGE, againQuestion } from "@/lib/admin/email-log";
import styles from "./emails.module.css";

const AGAIN_WORDS = {
  gone: "That e-mail can no longer be sent again — nothing was sent.",
  failed: "It was not sent — please try again.",
  "signed-out": "You are signed out — sign in again. Nothing was sent.",
};

/**
 * THE LAST 30 DAYS (§9.16; 962:9160 …, phone 965:9062): every customer e-mail, e-mail 4 and the alerts, newest first,
 * 25 at a time — WHO, WHICH EMAIL, WHEN, RESULT and Send again (asks first). Read-only on the phone. Fix and send
 * comes with the bounces (9.7d).
 */
export function EmailLog({ initial }: { initial: LogRow[] }) {
  const [log, setLog] = useState(initial);
  const [shown, setShown] = useState(LOG_PAGE);
  const [asking, setAsking] = useState<LogRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<{ text: string; error?: boolean } | null>(
    null,
  );

  const again = async (row: LogRow) => {
    setBusy(true);
    const r = await sendAgainAction(row.id);
    setBusy(false);
    setAsking(null);
    if ("log" in r) setLog(r.log);
    setLine(
      r.kind === "sent"
        ? { text: `Sent again to ${row.who}.` }
        : { text: AGAIN_WORDS[r.kind], error: true },
    );
  };

  return (
    <section className={styles.log} aria-labelledby="e-log">
      <h2 id="e-log" className={styles.eyebrow}>
        The last 30 days
      </h2>
      {line && (
        <p
          className={line.error ? styles.rowError : styles.rowSaved}
          role={line.error ? "alert" : "status"}
        >
          {line.text}
        </p>
      )}
      {log.length === 0 ? (
        <p className={styles.note}>Nothing was sent in the last 30 days.</p>
      ) : (
        <>
          <div className={styles.logColumns} aria-hidden>
            <span>Who</span>
            <span>Which email</span>
            <span>When</span>
            <span>Result</span>
          </div>
          <ol className={styles.logRows} aria-labelledby="e-log">
            {log.slice(0, shown).map((r) => (
              <li key={r.id} className={styles.logRow}>
                <span className={styles.logWho}>
                  {r.who}
                  <span className={styles.logPhoneOnly}> · {r.email}</span>
                </span>
                <span className={styles.logEmail}>{r.email}</span>
                <span className={styles.logWhen}>{r.when}</span>
                <span className={styles.logResult}>
                  <span
                    className={`${styles.tag} ${
                      r.result === "Bounced"
                        ? styles.on
                        : r.result === "Failed"
                          ? styles.failed
                          : ""
                    }`}
                  >
                    {r.result}
                  </span>
                </span>
                {r.canAgain && (
                  <span className={styles.logAction}>
                    <Button
                      variant="outline"
                      size="compact"
                      className={styles.again}
                      aria-label={`Send again: ${r.email} to ${r.who}`}
                      onClick={() => {
                        setLine(null);
                        setAsking(r);
                      }}
                    >
                      Send again
                    </Button>
                  </span>
                )}
              </li>
            ))}
          </ol>
          {shown < log.length && (
            <div className={styles.more}>
              <Button
                variant="outline"
                size="compact"
                onClick={() => setShown((n) => n + LOG_PAGE)}
              >
                Show more
              </Button>
              <span className={styles.small}>
                {shown} of {log.length} shown
              </span>
            </div>
          )}
        </>
      )}
      <Overlay
        open={asking !== null}
        onClose={() => setAsking(null)}
        title={asking ? againQuestion(asking.email, asking.who) : "Send again?"}
        description="It goes now, as its own e-mail, and shows at the top of this list."
        classNames={{ body: styles.dialogBody }}
      >
        <div className={styles.dialogButtons}>
          <Button
            busy={busy}
            busyLabel="Sending"
            onClick={() => asking && void again(asking)}
          >
            Send again
          </Button>
          <Button variant="outline" onClick={() => setAsking(null)}>
            Cancel
          </Button>
        </div>
      </Overlay>
    </section>
  );
}
