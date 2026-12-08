"use client";

import { useState } from "react";
import {
  fixAndSendAction,
  sendAgainAction,
} from "@/app/admin/(shell)/emails/actions";
import form from "@/components/admin/add-order/add-order.module.css";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Overlay } from "@/components/ui/overlay";
import type { LogRow } from "@/db/email-log-repo";
import { LOG_PAGE, againQuestion } from "@/lib/admin/email-log";
import { FIX_WORDS } from "@/lib/mail/fix-words";
import styles from "./emails.module.css";

const AGAIN_WORDS = {
  gone: "That e-mail can no longer be sent again — nothing was sent.",
  failed: "It was not sent — please try again.",
  "signed-out": "You are signed out — sign in again. Nothing was sent.",
};

/**
 * THE LAST 30 DAYS (§9.16; 962:9160 …, phone 965:9062): every customer e-mail, e-mail 4 and the alerts, newest first,
 * 25 at a time — WHO, WHICH EMAIL, WHEN, RESULT and Send again (asks first); a Bounced row has Fix and send (962:9189):
 * the address opens, Save and send corrects it on the order or enquiry and sends again. Read-only on the phone.
 */
export function EmailLog({ initial }: { initial: LogRow[] }) {
  const [log, setLog] = useState(initial);
  const [shown, setShown] = useState(LOG_PAGE);
  const [asking, setAsking] = useState<LogRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<{ text: string; error?: boolean } | null>(
    null,
  );

  const [fixing, setFixing] = useState<LogRow | null>(null);
  const [address, setAddress] = useState("");
  const [fixError, setFixError] = useState<string | null>(null);

  const fix = async (row: LogRow) => {
    setBusy(true);
    const r = await fixAndSendAction(row.id, address);
    setBusy(false);
    if (r.kind === "invalid") {
      setFixError(FIX_WORDS.invalid);
      return;
    }
    if ("log" in r) setLog(r.log);
    setFixing(null);
    setLine(
      r.kind === "sent"
        ? { text: FIX_WORDS.sent(address.trim()) }
        : {
            text: r.kind === "gone" ? FIX_WORDS.gone : AGAIN_WORDS[r.kind],
            error: true,
          },
    );
  };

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
                {(r.canAgain || r.canFix) && (
                  <span className={styles.logAction}>
                    {r.canFix ? (
                      <Button
                        variant="outline"
                        size="compact"
                        className={styles.again}
                        aria-label={`Fix and send: ${r.email} to ${r.who}`}
                        onClick={() => {
                          setLine(null);
                          setFixError(null);
                          setAddress(r.to);
                          setFixing(r);
                        }}
                      >
                        Fix and send
                      </Button>
                    ) : (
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
                    )}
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
      <p className={styles.bounceNote}>{FIX_WORDS.note}</p>
      <Overlay
        open={fixing !== null}
        onClose={() => setFixing(null)}
        title="Fix and send"
        description={
          fixing
            ? `“${fixing.email.replace(/ \(sent again\)$/, "")}” to ${fixing.who} bounced. Correct the address: it is saved on the ${fixing.fixOn} and the e-mail goes again.`
            : undefined
        }
        classNames={{ body: styles.dialogBody }}
      >
        <form
          className={styles.fixForm}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (fixing) void fix(fixing);
          }}
        >
          <div className={form.field}>
            <label htmlFor="e-fix" className={styles.label}>
              E-mail address
            </label>
            <input
              id="e-fix"
              type="email"
              autoComplete="off"
              className={`${form.input} ${styles.input}`}
              value={address}
              aria-invalid={fixError ? true : undefined}
              aria-describedby="e-fix-error"
              onChange={(e) => {
                setAddress(e.target.value);
                setFixError(null);
              }}
            />
            <FieldError id="e-fix-error" message={fixError} />
          </div>
          <div className={styles.dialogButtons}>
            <Button type="submit" busy={busy} busyLabel="Sending">
              Save and send
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setFixing(null)}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Overlay>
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
