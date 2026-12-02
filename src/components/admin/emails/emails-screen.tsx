"use client";

import Link from "next/link";
import { useId, useState } from "react";
import {
  saveEmailTextsAction,
  sendTestAction,
  setEmailSwitchAction,
} from "@/app/admin/(shell)/emails/actions";
import form from "@/components/admin/add-order/add-order.module.css";
import { LeaveGuard } from "@/components/admin/leave-guard";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Overlay } from "@/components/ui/overlay";
import {
  EMAIL_ROWS,
  SIGN_OFF_MAX,
  TEST_SENDS,
  YEAR_NOTE_MAX,
  switchSaved,
  type EmailRow,
  type EmailTextErrors,
  type EmailTexts,
  type SwitchKey,
} from "@/lib/admin/emails";
import type { LogRow } from "@/db/email-log-repo";
import type { SendingStatus } from "@/lib/mail/sending-status";
import { EmailLog } from "./email-log";
import styles from "./emails.module.css";

type Switches = Record<SwitchKey, boolean>;
type Notice = { key: SwitchKey; text: string; error?: boolean };

const SIGNED_OUT = "You are signed out — sign in again. Nothing was saved.";

/**
 * Emails (§9.16; 962:9022, phone 965:9062), Owner: the thirteen rows (what sets each off, when, and its state — the
 * switchable ones save at once), the note on “Always on”; on desktop also Send me a test, WHAT YOU CAN CHANGE (the
 * sign-off and the “A year later” note, Save), WHERE REPLIES GO and SENDING; then THE LAST 30 DAYS.
 */
export function EmailsScreen({
  switches,
  texts,
  replyTo,
  sending,
  log,
}: {
  switches: Switches;
  texts: EmailTexts;
  replyTo: string;
  sending: SendingStatus;
  /** THE LAST 30 DAYS (9.7c). */
  log: LogRow[];
}) {
  const [on, setOn] = useState(switches);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [testLine, setTestLine] = useState<string | null>(null);

  const flip = async (key: SwitchKey) => {
    const next = !on[key];
    setOn((s) => ({ ...s, [key]: next }));
    setNotice(null);
    const r = await setEmailSwitchAction(key, next);
    if (r.kind === "saved") setNotice({ key, text: switchSaved(key, next) });
    else {
      setOn((s) => ({ ...s, [key]: !next }));
      setNotice({
        key,
        error: true,
        text:
          r.kind === "signed-out"
            ? SIGNED_OUT
            : "Not saved — the e-mail stays as it was. Please try again.",
      });
    }
  };

  return (
    <>
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>Emails</h1>
          <p className={styles.subtitle}>
            The e-mails customers get about their orders. You choose when they
            go — the wording lives in the code, so the parts the law requires
            cannot be deleted by accident.
          </p>
        </div>
        <TestButton onSent={setTestLine} />
      </div>
      {testLine && (
        <p className={styles.saved} role="status">
          {testLine}
        </p>
      )}

      <div className={styles.layout}>
        <section className={styles.list} aria-labelledby="e-list">
          <h2 id="e-list" className={styles.eyebrow}>
            Customer e-mails
          </h2>
          <div className={styles.columns} aria-hidden>
            <span>Email</span>
            <span>What sets it off</span>
            <span>When</span>
            <span>State</span>
          </div>
          <ul className={styles.rows} aria-labelledby="e-list">
            {EMAIL_ROWS.map((row) => (
              <Row
                key={row.id}
                row={row}
                on={on}
                notice={notice}
                onFlip={(k) => void flip(k)}
              />
            ))}
          </ul>
          <p className={styles.note}>
            “Always on” means the law or the order depends on it — the
            confirmation carries your cancellation rights, so it cannot be
            switched off here (an order you add yourself can go without the
            reminder and change e-mails; its confirmation, payment links and
            cancellation always go).
          </p>
        </section>

        <div className={styles.side}>
          <TextsCard initial={texts} />
          <section className={styles.card} aria-labelledby="e-replies">
            <h2 id="e-replies" className={styles.eyebrow}>
              Where replies go
            </h2>
            <p className={styles.address}>{replyTo}</p>
            <p className={styles.cardText}>
              Every email carries this as the reply address, so a customer’s
              answer lands in your normal inbox and you reply there as usual.
              The site never reads that mailbox.
            </p>
            <Link className={styles.link} href="/admin/settings#s-business">
              Change in Settings
            </Link>
          </section>
          <section className={styles.card} aria-labelledby="e-sending">
            <h2 id="e-sending" className={styles.eyebrow}>
              Sending
            </h2>
            <dl className={styles.facts}>
              <dt>Sent from</dt>
              <dd>{sending.domain}</dd>
              <dt>SPF</dt>
              <dd>{sending.spf}</dd>
              <dt>DKIM</dt>
              <dd>{sending.dkim}</dd>
              <dt>DMARC</dt>
              <dd>{sending.dmarc}</dd>
            </dl>
            <p className={styles.small}>
              These three records are what keep the emails out of spam.
            </p>
          </section>
        </div>
      </div>
      <EmailLog initial={log} />
    </>
  );
}

function Row({
  row,
  on,
  notice,
  onFlip,
}: {
  row: EmailRow;
  on: Switches;
  notice: Notice | null;
  onFlip: (k: SwitchKey) => void;
}) {
  const nameId = `e-row-${row.id}`;
  const s = row.state;
  const mine = s.kind === "switch" && notice?.key === s.key ? notice : null;
  return (
    <li className={styles.row}>
      <span id={nameId} className={styles.name}>
        {row.name}
      </span>
      <span className={styles.trigger}>{row.trigger}</span>
      <span className={styles.when}>{row.when}</span>
      <span className={styles.state}>
        {s.kind === "always" && <span className={styles.tag}>Always on</span>}
        {s.kind === "none" && (
          <span className={styles.tag}>
            <span aria-hidden>—</span>
            <span className="visually-hidden">Not sent on its own</span>
          </span>
        )}
        {s.kind === "switch" && (
          <button
            type="button"
            role="switch"
            aria-checked={on[s.key]}
            aria-labelledby={nameId}
            className={styles.switch}
            onClick={() => onFlip(s.key)}
          >
            <span className={`${styles.tag} ${on[s.key] ? styles.on : ""}`}>
              {on[s.key] ? "On" : "Off"}
            </span>
          </button>
        )}
      </span>
      {mine && (
        <p
          className={mine.error ? styles.rowError : styles.rowSaved}
          role={mine.error ? "alert" : "status"}
        >
          {mine.text}
        </p>
      )}
    </li>
  );
}

/** WHAT YOU CAN CHANGE (962:9134): the sign-off and the “A year later” note, Save (§11.5). Desktop only. */
function TextsCard({ initial }: { initial: EmailTexts }) {
  const [t, setT] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [errors, setErrors] = useState<EmailTextErrors>({});
  const [line, setLine] = useState<{ text: string; error?: boolean } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(t) !== JSON.stringify(saved);
  const set = (k: keyof EmailTexts, v: string) => {
    setT((x) => ({ ...x, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
    setLine(null);
  };

  return (
    <form
      className={styles.card}
      aria-labelledby="e-change"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setLine(null);
        const r = await saveEmailTextsAction(t);
        setBusy(false);
        if (r.kind === "saved") {
          setSaved(t);
          setLine({ text: "Saved — the next e-mails use it." });
        } else if (r.kind === "invalid") setErrors(r.errors);
        else
          setLine({
            error: true,
            text:
              r.kind === "signed-out"
                ? SIGNED_OUT
                : "Nothing was saved — please try again.",
          });
      }}
    >
      <LeaveGuard dirty={dirty} />
      <h2 id="e-change" className={styles.eyebrow}>
        What you can change
      </h2>
      <div className={form.field}>
        <label htmlFor="e-signOff" className={styles.label}>
          Sign-off
        </label>
        <input
          id="e-signOff"
          className={`${form.input} ${styles.input}`}
          value={t.signOff}
          maxLength={SIGN_OFF_MAX + 20}
          aria-invalid={errors.signOff ? true : undefined}
          aria-describedby="e-signOff-error"
          onChange={(e) => set("signOff", e.target.value)}
        />
        <FieldError id="e-signOff-error" message={errors.signOff ?? null} />
      </div>
      <div className={form.field}>
        <label htmlFor="e-yearNote" className={styles.label}>
          The “a year later” note
        </label>
        <textarea
          id="e-yearNote"
          className={`${form.input} ${form.area} ${styles.input} ${styles.area}`}
          value={t.yearNote}
          maxLength={YEAR_NOTE_MAX + 50}
          aria-invalid={errors.yearNote ? true : undefined}
          aria-describedby="e-yearNote-error"
          onChange={(e) => set("yearNote", e.target.value)}
        />
        <FieldError id="e-yearNote-error" message={errors.yearNote ?? null} />
      </div>
      <div className={styles.saveRow}>
        <Button
          type="submit"
          size="compact"
          className={styles.save}
          busy={busy}
          busyLabel="Saving"
        >
          Save
        </Button>
        <p className={styles.small}>
          Everything else is fixed: the order details, the money, the allergens
          and the legal wording.
        </p>
      </div>
      {line && (
        <p
          className={line.error ? styles.rowError : styles.rowSaved}
          role={line.error ? "alert" : "status"}
        >
          {line.text}
        </p>
      )}
    </form>
  );
}

/** Send me a test (§9.16): one of the sends, sample data, “[Test] ” subject, to the signed-in person. Desktop only. */
function TestButton({ onSent }: { onSent: (line: string) => void }) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState(TEST_SENDS[0].id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const legend = useId();

  return (
    <>
      <Button
        variant="outline"
        className={styles.test}
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        Send me a test
      </Button>
      <Overlay
        open={open}
        onClose={() => setOpen(false)}
        title="Send me a test"
        description="It goes to you only, with sample details and “[Test]” in the subject."
        classNames={{ body: styles.dialogBody }}
      >
        <form
          className={styles.dialogBody}
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            const r = await sendTestAction(choice);
            setBusy(false);
            if (r.kind === "sent") {
              setOpen(false);
              onSent(`Test sent to ${r.to}`);
            } else
              setError(
                r.kind === "signed-out"
                  ? "You are signed out — sign in again. Nothing was sent."
                  : "The test was not sent — please try again.",
              );
          }}
        >
          <fieldset className={styles.pick} aria-labelledby={legend}>
            <legend id={legend} className={styles.label}>
              Which e-mail?
            </legend>
            <div className={styles.choices}>
              {TEST_SENDS.map((r) => (
                <label key={r.id} className={styles.choice}>
                  <input
                    type="radio"
                    name="test-email"
                    value={r.id}
                    checked={choice === r.id}
                    onChange={() => setChoice(r.id)}
                  />
                  <span>{r.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {error && (
            <p className={styles.rowError} role="alert">
              {error}
            </p>
          )}
          <div className={styles.dialogButtons}>
            <Button type="submit" busy={busy} busyLabel="Sending">
              Send the test
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Overlay>
    </>
  );
}
