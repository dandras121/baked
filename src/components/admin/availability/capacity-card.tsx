"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import form from "@/components/admin/add-order/add-order.module.css";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import styles from "./availability.module.css";

type Field = { key: string; label: string; value: number };
type Outcome =
  | { kind: "saved" | "signed-out" | "failed" }
  | { kind: "invalid"; errors: Record<string, string | undefined> };

/**
 * HOW MANY / HOW SOON (§9.11; 942:8555, 942:8559): the value and its note, and Change → the fields inline with Save and
 * Cancel. Saved at once; nothing booked is cancelled.
 */
export function CapacityCard({
  id,
  title,
  value,
  hint,
  fields,
  save,
}: {
  id: string;
  title: string;
  value: string;
  hint: string;
  fields: Field[];
  save: (...values: string[]) => Promise<Outcome>;
}) {
  const router = useRouter();
  const uid = useId();
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [line, setLine] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const change = useRef<HTMLButtonElement>(null);

  const start = () => {
    setValues(fields.map((f) => String(f.value)));
    setErrors({});
    setLine(null);
    setEditing(true);
  };
  const stop = () => {
    setEditing(false);
    requestAnimationFrame(() => change.current?.focus());
  };
  const submit = async () => {
    setBusy(true);
    setLine(null);
    const r = await save(...values);
    setBusy(false);
    if (r.kind === "saved") {
      stop();
      router.refresh();
    } else if (r.kind === "invalid") setErrors(r.errors);
    else
      setLine(
        r.kind === "signed-out"
          ? "You are signed out — sign in again. Nothing was changed."
          : "Nothing was changed — please try again.",
      );
  };

  return (
    <section className={styles.card} aria-labelledby={id}>
      <div className={styles.cardHead}>
        <h2 id={id} className={styles.eyebrow}>
          {title}
        </h2>
        {!editing && (
          <button
            ref={change}
            type="button"
            className={styles.change}
            aria-label={`Change ${title.toLowerCase()}`}
            onClick={start}
          >
            Change
          </button>
        )}
      </div>
      {!editing ? (
        <>
          <p className={styles.value}>{value}</p>
          <p className={`${styles.hint} ${styles.wide}`}>{hint}</p>
        </>
      ) : (
        <form
          className={styles.edit}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className={styles.fields}>
            {fields.map((f, i) => {
              const fid = `${uid}-${f.key}`;
              return (
                <div key={f.key} className={form.field}>
                  <label htmlFor={fid} className={form.label}>
                    {f.label}
                  </label>
                  <input
                    id={fid}
                    className={form.input}
                    inputMode="numeric"
                    autoFocus={i === 0}
                    value={values[i] ?? ""}
                    aria-invalid={errors[f.key] ? true : undefined}
                    aria-describedby={`${fid}-error`}
                    onChange={(e) => {
                      const next = [...values];
                      next[i] = e.target.value;
                      setValues(next);
                      setErrors((x) => ({ ...x, [f.key]: undefined }));
                    }}
                  />
                  <FieldError
                    id={`${fid}-error`}
                    message={errors[f.key] ?? null}
                  />
                </div>
              );
            })}
          </div>
          <p className={styles.hint}>
            Lowering it cancels nothing already booked.
          </p>
          <div className={styles.editButtons}>
            <Button type="submit" busy={busy} busyLabel="Saving">
              Save
            </Button>
            <Button variant="outline" onClick={stop} disabled={busy}>
              Cancel
            </Button>
          </div>
          {line && (
            <p className={styles.error} role="alert">
              {line}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
