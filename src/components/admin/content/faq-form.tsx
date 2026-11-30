"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  deleteFaqAction,
  saveFaqAction,
} from "@/app/admin/(shell)/content/actions";
import form from "@/components/admin/add-order/add-order.module.css";
import { LeaveGuard } from "@/components/admin/leave-guard";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Overlay } from "@/components/ui/overlay";
import { FAQ_LIMITS, type FaqErrors, type FaqForm } from "@/lib/admin/faq-form";
import { FAQ_CATEGORIES } from "@/lib/faq";
import styles from "./content.module.css";
import { TextEditor } from "./text-editor";

const SIGNED_OUT = "You are signed out — sign in again. Nothing was saved.";

/**
 * Add a question · Edit (§9.12; `/admin/content/faq/new`, `/admin/content/faq/[id]`): Question (up to 140), where it
 * goes (the FAQ categories, §4.4), the answer (plain text with links and business details, up to 2,000), Save,
 * Delete this question (edit only, confirm). A new question opens empty.
 */
export function FaqFormScreen({
  id,
  initial,
}: {
  id: number | null;
  initial: FaqForm;
}) {
  const router = useRouter();
  const [f, setF] = useState(initial);
  const [errors, setErrors] = useState<FaqErrors>({});
  const [line, setLine] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [left, setLeft] = useState(false);
  const dirty =
    !left &&
    (f.question !== initial.question ||
      f.category !== initial.category ||
      f.answer !== initial.answer);
  const set = (k: keyof FaqForm, v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const save = async () => {
    setBusy(true);
    setLine(null);
    const r = await saveFaqAction(id, f);
    setBusy(false);
    if (r.kind === "saved") {
      setLeft(true);
      router.push("/admin/content?saved=1");
    } else if (r.kind === "invalid") setErrors(r.errors);
    else
      setLine(
        r.kind === "signed-out"
          ? SIGNED_OUT
          : r.kind === "gone"
            ? "This question was deleted meanwhile — nothing was saved."
            : "Nothing was saved — please try again.",
      );
  };

  const remove = async () => {
    if (id === null) return;
    const r = await deleteFaqAction(id);
    setDeleting(false);
    if (r.kind === "deleted" || r.kind === "gone") {
      setLeft(true);
      router.push("/admin/content?deleted=1");
    } else
      setLine(
        r.kind === "signed-out"
          ? "You are signed out — sign in again. Nothing was deleted."
          : "Nothing was deleted — please try again.",
      );
  };

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <LeaveGuard dirty={dirty} />
      <Link href="/admin/content" className={styles.back}>
        ‹ Back to content
      </Link>
      <div className={styles.head}>
        <h1 className={styles.title}>
          {id === null ? "Add a question" : "Edit a question"}
        </h1>
        <Button type="submit" busy={busy} busyLabel="Saving">
          Save
        </Button>
      </div>
      {line && (
        <p className={styles.alert} role="alert">
          {line}
        </p>
      )}
      <section className={styles.card} aria-label="The question">
        <div className={form.field}>
          <label htmlFor="faq-question" className={form.label}>
            Question
          </label>
          <input
            id="faq-question"
            className={form.input}
            value={f.question}
            maxLength={FAQ_LIMITS.question + 40}
            aria-invalid={errors.question ? true : undefined}
            aria-describedby="faq-question-count faq-question-error"
            onChange={(e) => set("question", e.target.value)}
          />
          <span id="faq-question-count" className={styles.hint}>
            {f.question.trim().length} / {FAQ_LIMITS.question}
          </span>
          <FieldError
            id="faq-question-error"
            message={errors.question ?? null}
          />
        </div>
        <div className={form.field}>
          <label htmlFor="faq-category" className={form.label}>
            Where it goes
          </label>
          <select
            id="faq-category"
            className={`${form.input} ${styles.selectField}`}
            value={f.category}
            aria-invalid={errors.category ? true : undefined}
            aria-describedby="faq-category-error"
            onChange={(e) => set("category", e.target.value)}
          >
            <option value="">Choose a heading…</option>
            {FAQ_CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
          <FieldError
            id="faq-category-error"
            message={errors.category ?? null}
          />
        </div>
        <TextEditor
          id="faq-answer"
          label="Answer"
          value={f.answer}
          onChange={(v) => set("answer", v)}
          max={FAQ_LIMITS.answer}
          error={errors.answer}
          hint="Business details (the phone, prices, the town…) are filled in from Settings."
        />
      </section>
      {id !== null && (
        <Button
          variant="text"
          className={styles.delete}
          onClick={() => setDeleting(true)}
        >
          Delete this question
        </Button>
      )}
      <Overlay
        open={deleting}
        onClose={() => setDeleting(false)}
        title="Delete this question?"
        description="It leaves the FAQ page now."
        classNames={{ body: styles.dialogBody }}
      >
        <Button onClick={() => void remove()}>Delete it</Button>
        <Button variant="outline" onClick={() => setDeleting(false)}>
          Keep it
        </Button>
      </Overlay>
    </form>
  );
}
