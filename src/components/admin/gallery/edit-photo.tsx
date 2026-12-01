"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import {
  deleteGalleryPhotoAction,
  galleryChangedAction,
  saveGalleryPhotoAction,
} from "@/app/admin/(shell)/gallery/actions";
import form from "@/components/admin/add-order/add-order.module.css";
import { Switch } from "@/components/admin/cake-form/options-card";
import photos from "@/components/admin/cake-form/photos.module.css";
import { upload } from "@/components/admin/cake-form/upload";
import { LeaveGuard } from "@/components/admin/leave-guard";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Overlay } from "@/components/ui/overlay";
import {
  ALT_MAX,
  CAPTION_MAX,
  homeLine,
  type AdminGalleryPhoto,
  type EditPhotoErrors,
  type EditPhotoForm,
} from "@/lib/admin/gallery";
import { OCCASIONS } from "@/lib/constants";
import type { BlobMode } from "@/lib/storage";
import styles from "./gallery.module.css";

const at = (f: { focalX: number; focalY: number }) =>
  `${Math.round(f.focalX * 100)}% ${Math.round(f.focalY * 100)}%`;

/**
 * Edit photo (§9.18; the desktop right panel 1633:11774, phone 1640:12148): the photo with its focal point (drag, or
 * the arrow keys 5 % a step) and Replace photo, Caption (required, up to 80), Occasion, Describe this photo, Showing /
 * Hidden, Show on Home, Save (live from the next page load), Delete this photo (confirm).
 */
export function EditPhoto({
  photo,
  slot,
  direct,
}: {
  photo: AdminGalleryPhoto;
  /** Its place on Home now, or null. */
  slot: number | null;
  direct: BlobMode;
}) {
  const uid = useId();
  const router = useRouter();
  const start: EditPhotoForm = {
    caption: photo.caption,
    occasion: photo.occasion,
    alt: photo.altText,
    showing: photo.showing,
    onHome: photo.homeOrder !== null,
    focalX: photo.focalX,
    focalY: photo.focalY,
  };
  const [f, setF] = useState(start);
  const [errors, setErrors] = useState<EditPhotoErrors>({});
  const [line, setLine] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [done, setDone] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const dirty =
    !done &&
    (Object.keys(start) as (keyof EditPhotoForm)[]).some(
      (k) => f[k] !== start[k],
    );
  const set = <K extends keyof EditPhotoForm>(k: K, v: EditPhotoForm[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const setFocal = (x: number, y: number) =>
    setF((v) => ({
      ...v,
      focalX: Math.min(1, Math.max(0, x)),
      focalY: Math.min(1, Math.max(0, y)),
    }));
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const pos = (ev: { clientX: number; clientY: number }) =>
      setFocal(
        (ev.clientX - box.left) / box.width,
        (ev.clientY - box.top) / box.height,
      );
    e.currentTarget.setPointerCapture(e.pointerId);
    pos(e);
    const el = e.currentTarget;
    const up = () => {
      el.removeEventListener("pointermove", pos);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
    el.addEventListener("pointermove", pos);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };

  const replace = async (file: File) => {
    setLine(null);
    setUploading(true);
    const r = await upload(file, 0, direct, "gallery", photo.id);
    setUploading(false);
    if (r.gallery) {
      await galleryChangedAction();
      setDone(true);
      router.replace(
        `/admin/gallery?edit=${photo.id}&replaced=1&at=${Date.now()}`,
      );
    } else setLine(r.words ?? "Nothing was changed — please try again.");
  };

  const save = async () => {
    setBusy(true);
    setLine(null);
    const r = await saveGalleryPhotoAction(photo.id, f);
    setBusy(false);
    if (r.kind === "saved") {
      setDone(true);
      router.replace(
        `/admin/gallery?edit=${photo.id}&saved=1&at=${Date.now()}`,
      );
    } else if (r.kind === "invalid") setErrors(r.errors);
    else
      setLine(
        r.kind === "full"
          ? "Four photos can be on Home — take one off first."
          : r.kind === "signed-out"
            ? "You are signed out — sign in again. Nothing was saved."
            : r.kind === "gone"
              ? "This photo was deleted meanwhile — nothing was saved."
              : "Nothing was saved — please try again.",
      );
  };

  const remove = async () => {
    const r = await deleteGalleryPhotoAction(photo.id);
    setDeleting(false);
    if (r.kind === "deleted" || r.kind === "gone") {
      setDone(true);
      router.replace(`/admin/gallery?deleted=1&at=${Date.now()}`);
    } else
      setLine(
        r.kind === "signed-out"
          ? "You are signed out — sign in again. Nothing was deleted."
          : "Nothing was deleted — please try again.",
      );
  };

  return (
    <section className={styles.edit} aria-labelledby={`${uid}-h`}>
      <LeaveGuard dirty={dirty} />
      <Link href="/admin/gallery" className={styles.back}>
        ‹ Back to Gallery
      </Link>
      <h2 id={`${uid}-h`} className={styles.editTitle}>
        <span className={styles.eyebrowWide}>Edit photo</span>
        <span className={styles.titleNarrow}>Edit photo</span>
      </h2>
      <p className={styles.editSub}>
        {photo.caption || "No caption yet"}
        {slot ? ` · slot ${slot} on Home` : ""}
      </p>
      <div className={styles.editCard}>
        <p className={`${styles.eyebrow} ${styles.narrowBlock}`}>The photo</p>
        {photo.imagePath ? (
          <div
            className={`${photos.main} ${styles.editPhoto}`}
            tabIndex={0}
            role="group"
            aria-label={`The photo — drag or use the arrow keys to set what the crop keeps (now ${at(f)})`}
            onPointerDown={drag}
            onKeyDown={(e) => {
              const d = {
                ArrowLeft: [-0.05, 0],
                ArrowRight: [0.05, 0],
                ArrowUp: [0, -0.05],
                ArrowDown: [0, 0.05],
              }[e.key];
              if (!d) return;
              e.preventDefault();
              setFocal(f.focalX + d[0], f.focalY + d[1]);
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photo.imagePath}
              alt={f.alt || f.caption}
              style={{ objectPosition: at(f) }}
              draggable={false}
            />
            <span
              className={photos.focal}
              style={{ left: `${f.focalX * 100}%`, top: `${f.focalY * 100}%` }}
              aria-hidden
            />
          </div>
        ) : (
          <span className={`${photos.main} ${styles.editPhoto}`} aria-hidden />
        )}
        <input
          ref={picker}
          type="file"
          accept="image/jpeg,image/png,image/heic,image/heif,.heic,.heif"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void replace(file);
          }}
        />
        <Button
          variant="outline"
          busy={uploading}
          busyLabel="Uploading"
          onClick={() => picker.current?.click()}
        >
          Replace photo
        </Button>

        <div className={form.field}>
          <label htmlFor={`${uid}-caption`} className={form.label}>
            Caption
          </label>
          <input
            id={`${uid}-caption`}
            className={form.input}
            value={f.caption}
            maxLength={CAPTION_MAX + 20}
            aria-invalid={errors.caption ? true : undefined}
            aria-describedby={`${uid}-caption-count ${uid}-caption-error`}
            onChange={(e) => set("caption", e.target.value)}
          />
          <span id={`${uid}-caption-count`} className={styles.count}>
            {f.caption.trim().length} / {CAPTION_MAX}
          </span>
          <FieldError
            id={`${uid}-caption-error`}
            message={errors.caption ?? null}
          />
        </div>

        <fieldset className={form.pillSet}>
          <legend className={form.label}>Occasion</legend>
          <div className={form.pills}>
            {[...OCCASIONS, { key: null, label: "None" }].map((o) => (
              <label key={o.key ?? "none"} className={form.pill}>
                <input
                  type="radio"
                  name={`${uid}-occasion`}
                  checked={f.occasion === o.key}
                  onChange={() => set("occasion", o.key)}
                />
                <span>{o.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className={form.field}>
          <label htmlFor={`${uid}-alt`} className={form.label}>
            Describe this photo (alt text)
          </label>
          <input
            id={`${uid}-alt`}
            className={form.input}
            value={f.alt}
            maxLength={ALT_MAX + 20}
            aria-invalid={errors.alt ? true : undefined}
            aria-describedby={`${uid}-alt-hint ${uid}-alt-error`}
            onChange={(e) => set("alt", e.target.value)}
          />
          <span id={`${uid}-alt-hint`} className={styles.hint}>
            Read aloud by screen readers. Empty = the caption.
          </span>
          <FieldError id={`${uid}-alt-error`} message={errors.alt ?? null} />
        </div>

        <fieldset className={form.pillSet}>
          <legend className={styles.eyebrow}>Visibility</legend>
          <div className={form.pills}>
            {(
              [
                [true, "Showing in the gallery"],
                [false, "Hidden"],
              ] as const
            ).map(([v, words]) => (
              <label key={words} className={form.pill}>
                <input
                  type="radio"
                  name={`${uid}-showing`}
                  checked={f.showing === v}
                  onChange={() => {
                    set("showing", v);
                    if (!v) set("onHome", false);
                  }}
                />
                <span>{words}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className={styles.homeRow}>
          <span id={`${uid}-home`} className={styles.homeLabel}>
            Show on Home
          </span>
          <Switch
            checked={f.onHome}
            onChange={(v) => set("onHome", v)}
            labelledBy={`${uid}-home`}
          />
          <span className={styles.homeHint}>
            {homeLine(f.onHome ? (slot ?? null) : null)}
          </span>
          <FieldError
            id={`${uid}-home-error`}
            message={errors.onHome ?? null}
          />
        </div>

        {line && (
          <p className={styles.alert} role="alert">
            {line}
          </p>
        )}
        <div className={styles.editButtons}>
          <Button busy={busy} busyLabel="Saving" onClick={() => void save()}>
            Save
          </Button>
          <Button variant="outline" onClick={() => setDeleting(true)}>
            Delete this photo
          </Button>
        </div>
      </div>
      <Overlay
        open={deleting}
        onClose={() => setDeleting(false)}
        title="Delete this photo for good?"
        description="It leaves the gallery and the Home page now."
        classNames={{ body: styles.dialogBody }}
      >
        <Button onClick={() => void remove()}>Delete it</Button>
        <Button variant="outline" onClick={() => setDeleting(false)}>
          Keep it
        </Button>
      </Overlay>
    </section>
  );
}
