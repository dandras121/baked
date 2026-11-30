"use client";

import { useId, useRef, useState } from "react";
import {
  pagePhotoChangedAction,
  updatePagePhotoAction,
} from "@/app/admin/(shell)/content/actions";
import form from "@/components/admin/add-order/add-order.module.css";
import photos from "@/components/admin/cake-form/photos.module.css";
import { upload } from "@/components/admin/cake-form/upload";
import { Button } from "@/components/ui/button";
import { PAGE_ALT_MAX, type PagePhoto } from "@/lib/page-photos";
import type { BlobMode } from "@/lib/storage";
import styles from "./content.module.css";

const SIGNED_OUT = "You are signed out — sign in again. Nothing was changed.";
const AGAIN = "Nothing was changed — please try again.";
const at = (p: PagePhoto) =>
  `${Math.round(p.focalX * 100)}% ${Math.round(p.focalY * 100)}%`;

/**
 * One page photo (§9.12; Bohoka 2026-11-30: the About Linda photos): the photo in its drawn box with its focal point
 * (drag, or the arrow keys 5 % a step), Replace, and its description. Every change is on the site at once.
 */
export function PagePhotoRow({
  slot,
  label,
  aspect,
  initial,
  direct,
}: {
  slot: string;
  label: string;
  aspect: number;
  initial: PagePhoto | null;
  direct: BlobMode;
}) {
  const uid = useId();
  const [photo, setPhoto] = useState(initial);
  const [alt, setAlt] = useState(initial?.alt ?? "");
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const picker = useRef<HTMLInputElement>(null);

  const answer = (r: { kind: string }, words: string) => {
    if (r.kind === "saved") setSaid(words);
    else setLine(r.kind === "signed-out" ? SIGNED_OUT : AGAIN);
  };
  const setFocal = (x: number, y: number, save: boolean) => {
    if (!photo) return;
    const focalX = Math.min(1, Math.max(0, x));
    const focalY = Math.min(1, Math.max(0, y));
    setPhoto({ ...photo, focalX, focalY });
    if (save)
      void updatePagePhotoAction(slot, { focalX, focalY }).then((r) =>
        answer(r, "Saved."),
      );
  };
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const pos = (ev: { clientX: number; clientY: number }) =>
      [
        (ev.clientX - box.left) / box.width,
        (ev.clientY - box.top) / box.height,
      ] as const;
    e.currentTarget.setPointerCapture(e.pointerId);
    let last = pos(e);
    setFocal(...last, false);
    const el = e.currentTarget;
    const move = (ev: PointerEvent) => {
      last = pos(ev);
      setFocal(...last, false);
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      setFocal(...last, true);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };

  const replace = async (file: File) => {
    setLine(null);
    setBusy(true);
    const r = await upload(file, 0, direct, "page", undefined, slot);
    setBusy(false);
    if (r.page) {
      setPhoto(r.page);
      answer(await pagePhotoChangedAction(), "The new photo is on the site.");
    } else setLine(r.words ?? AGAIN);
  };

  return (
    <li className={styles.photoRow}>
      <h3 className={styles.photoName}>{label}</h3>
      {photo ? (
        <div
          className={photos.main}
          style={{ aspectRatio: aspect }}
          tabIndex={0}
          role="group"
          aria-label={`${label} — drag or use the arrow keys to set what the crop keeps (now ${at(photo)})`}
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
            setFocal(photo.focalX + d[0], photo.focalY + d[1], true);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photo.src}
            alt={photo.alt}
            style={{ objectPosition: at(photo) }}
            draggable={false}
          />
          <span
            className={photos.focal}
            style={{
              left: `${photo.focalX * 100}%`,
              top: `${photo.focalY * 100}%`,
            }}
            aria-hidden
          />
        </div>
      ) : (
        <span
          className={photos.main}
          style={{ aspectRatio: aspect }}
          aria-hidden
        />
      )}
      {photo && (
        <p className={styles.hint}>
          Drag on the photo to choose what the crop keeps on every screen.
        </p>
      )}
      <input
        ref={picker}
        type="file"
        accept="image/jpeg,image/png,image/heic,image/heif,.heic,.heif"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void replace(f);
        }}
      />
      <Button
        variant="outline"
        busy={busy}
        busyLabel="Uploading"
        aria-label={`${photo ? "Replace" : "Add"} ${label}`}
        onClick={() => picker.current?.click()}
      >
        {photo ? "Replace" : "Add a photo"}
      </Button>
      {photo && (
        <div className={form.field}>
          <label htmlFor={`${uid}-alt`} className={form.label}>
            Describe this photo
          </label>
          <input
            id={`${uid}-alt`}
            className={form.input}
            value={alt}
            maxLength={PAGE_ALT_MAX}
            aria-describedby={`${uid}-alt-hint`}
            onChange={(e) => setAlt(e.target.value)}
            onBlur={() => {
              if (alt === photo.alt) return;
              setPhoto({ ...photo, alt });
              void updatePagePhotoAction(slot, { alt }).then((r) =>
                answer(r, "Saved."),
              );
            }}
          />
          <span id={`${uid}-alt-hint`} className={styles.hint}>
            For people who cannot see it, e.g. “Linda icing a wedding cake in
            her kitchen”.
          </span>
        </div>
      )}
      <p className="visually-hidden" role="status">
        {said}
      </p>
      {line && (
        <p className={styles.error} role="alert">
          {line}
        </p>
      )}
    </li>
  );
}
