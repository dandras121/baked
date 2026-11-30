"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveLegalAction } from "@/app/admin/(shell)/content/actions";
import { LeaveGuard } from "@/components/admin/leave-guard";
import { Button } from "@/components/ui/button";
import {
  LEGAL_LIMITS,
  type LegalErrors,
  type LegalForm,
} from "@/lib/admin/legal-form";
import styles from "./content.module.css";
import { TextEditor } from "./text-editor";

/**
 * A legal page (§9.12; `/admin/content/legal/[slug]`, not drawn): its title, “updated {date}”, the introduction and
 * the text in the small format — headings (two levels; each heading a numbered section with its own link on the
 * page), paragraphs, lists, links, bold, business details. Save makes a new revision dated today; earlier ones stay.
 */
export function LegalFormScreen({
  slug,
  title,
  updated,
  revisions,
  initial,
}: {
  slug: string;
  title: string;
  updated: string | null;
  revisions: number;
  initial: LegalForm;
}) {
  const router = useRouter();
  const [f, setF] = useState(initial);
  const [errors, setErrors] = useState<LegalErrors>({});
  const [line, setLine] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(false);
  const dirty = !left && (f.intro !== initial.intro || f.body !== initial.body);
  const set = (k: keyof LegalForm, v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const save = async () => {
    setBusy(true);
    setLine(null);
    const r = await saveLegalAction(slug, f);
    setBusy(false);
    if (r.kind === "saved" || r.kind === "unchanged") {
      setLeft(true);
      router.push(
        `/admin/content?${r.kind === "saved" ? "page" : "same"}=${slug}`,
      );
    } else if (r.kind === "invalid") setErrors(r.errors);
    else
      setLine(
        r.kind === "signed-out"
          ? "You are signed out — sign in again. Nothing was saved."
          : "Nothing was saved — please try again.",
      );
  };

  return (
    <form
      className={`${styles.form} ${styles.wideForm}`}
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
        <div>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.subtitle}>
            {updated ? `Updated ${updated}` : "Not saved yet"} ·{" "}
            {revisions === 1 ? "1 version kept" : `${revisions} versions kept`}
          </p>
        </div>
        <Button type="submit" busy={busy} busyLabel="Saving">
          Save
        </Button>
      </div>
      {line && (
        <p className={styles.alert} role="alert">
          {line}
        </p>
      )}
      <p className={styles.hint}>
        Saving makes a new version dated today. Orders keep the version their
        customer accepted.
      </p>
      <section className={styles.card} aria-label="The page">
        <TextEditor
          id="legal-intro"
          label="Introduction"
          short
          value={f.intro}
          onChange={(v) => set("intro", v)}
          max={LEGAL_LIMITS.intro}
          error={errors.intro}
        />
        <TextEditor
          id="legal-body"
          label="The page"
          legal
          value={f.body}
          onChange={(v) => set("body", v)}
          max={LEGAL_LIMITS.body}
          error={errors.body}
          hint="Each Heading starts a numbered section and appears under “On this page”."
        />
      </section>
    </form>
  );
}
