"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { closeRangeAction } from "@/app/admin/(shell)/availability/actions";
import form from "@/components/admin/add-order/add-order.module.css";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Overlay } from "@/components/ui/overlay";
import type { Availability } from "@/db/availability-repo";
import {
  checkClose,
  closeWithOrdersLine,
  lastCalendarDay,
  NOTE_MAX,
} from "@/lib/admin/availability";
import { formatShortDate } from "@/lib/london-time";
import styles from "./availability.module.css";

type Errors = { from?: string; to?: string; note?: string };

/**
 * Close a day · Close a range (§9.11): the day (or the first and last day) and an optional note (“holiday”). Each day
 * of a range is stored on its own with the same note. Days with orders are named: they stay booked; no new orders.
 * Mounted afresh for every opening (its key), so it always opens empty (§0.6).
 */
export function CloseDialog({
  mode,
  onClose,
  a,
}: {
  mode: "day" | "range" | null;
  onClose: () => void;
  a: Availability;
}) {
  const router = useRouter();
  const uid = useId();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [line, setLine] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const last = lastCalendarDay(a.today);

  const end = mode === "day" ? from : to;
  const chosen = checkClose(from, end, note, a.today, last);
  const withOrders = chosen.ok
    ? chosen.value.days.filter(
        (d) => (a.booked.get(d) ?? 0) > 0 && !a.closed.has(d),
      )
    : [];

  const submit = async () => {
    setBusy(true);
    setLine(null);
    const r = await closeRangeAction(from, end, note);
    setBusy(false);
    if (r.kind === "saved") {
      onClose();
      router.refresh();
    } else if (r.kind === "invalid")
      setErrors(
        mode === "day"
          ? { from: r.errors.from ?? r.errors.to, note: r.errors.note }
          : r.errors,
      );
    else
      setLine(
        r.kind === "signed-out"
          ? "You are signed out — sign in again. Nothing was closed."
          : "Nothing was closed — please try again.",
      );
  };

  const date = (
    key: "from" | "to",
    label: string,
    value: string,
    set: (v: string) => void,
  ) => {
    const id = `${uid}-${key}`;
    return (
      <div className={form.field}>
        <label htmlFor={id} className={form.label}>
          {label}
        </label>
        <input
          id={id}
          type="date"
          className={form.input}
          min={a.today}
          max={last}
          value={value}
          aria-invalid={errors[key] ? true : undefined}
          aria-describedby={`${id}-error`}
          onChange={(e) => {
            set(e.target.value);
            setErrors((x) => ({ ...x, [key]: undefined }));
          }}
        />
        <FieldError id={`${id}-error`} message={errors[key] ?? null} />
      </div>
    );
  };

  return (
    <Overlay
      open={mode !== null}
      onClose={onClose}
      title={mode === "range" ? "Close a range" : "Close a day"}
      description="Customers see closed days as fully booked."
      classNames={{ body: styles.dayBody }}
    >
      <form
        className={styles.dayBody}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {mode === "range" ? (
          <div className={styles.fields}>
            {date("from", "First day", from, setFrom)}
            {date("to", "Last day", to, setTo)}
          </div>
        ) : (
          date("from", "Day", from, setFrom)
        )}
        <div className={form.field}>
          <label htmlFor={`${uid}-note`} className={form.label}>
            Note (optional)
          </label>
          <input
            id={`${uid}-note`}
            className={form.input}
            value={note}
            maxLength={NOTE_MAX + 20}
            aria-invalid={errors.note ? true : undefined}
            aria-describedby={`${uid}-note-hint ${uid}-note-error`}
            onChange={(e) => {
              setNote(e.target.value);
              setErrors((x) => ({ ...x, note: undefined }));
            }}
          />
          <span id={`${uid}-note-hint`} className={styles.hint}>
            Only you see it — for example “holiday”.
          </span>
          <FieldError id={`${uid}-note-error`} message={errors.note ?? null} />
        </div>
        {withOrders.length > 0 && (
          <ul className={styles.warnings} aria-live="polite">
            {withOrders.map((d) => (
              <li key={d}>
                {closeWithOrdersLine(formatShortDate(d), a.booked.get(d)!)}
              </li>
            ))}
          </ul>
        )}
        <Button type="submit" busy={busy} busyLabel="Closing">
          {mode === "range" ? "Close these days" : "Close this day"}
        </Button>
        <Button variant="outline" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        {line && (
          <p className={styles.error} role="alert">
            {line}
          </p>
        )}
      </form>
    </Overlay>
  );
}
