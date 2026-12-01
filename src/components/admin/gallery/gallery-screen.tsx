"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  galleryChangedAction,
  reorderGalleryAction,
  reorderHomeAction,
  toggleHomeAction,
} from "@/app/admin/(shell)/gallery/actions";
import { useReorder } from "@/components/admin/use-reorder";
import { Button } from "@/components/ui/button";
import {
  GALLERY_ADMIN_PAGE,
  GALLERY_WORDS,
  galleryHeader,
  HOME_PICKS,
  occasionWords,
  type AdminGalleryPhoto,
} from "@/lib/admin/gallery";
import { upload } from "@/components/admin/cake-form/upload";
import type { BlobMode } from "@/lib/storage";
import { EditPhoto } from "./edit-photo";
import styles from "./gallery.module.css";

const SIGNED_OUT = "You are signed out — sign in again. Nothing was changed.";
const CHANGED = "The list had changed — reload the page. Nothing was moved.";
const AGAIN = "Nothing was changed — please try again.";

const Grip = () => (
  <svg viewBox="0 0 8 14" width="8" height="14" aria-hidden>
    {[1, 7].flatMap((x) =>
      [1, 7, 13].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.3" />),
    )}
  </svg>
);

function Thumb({ p, className }: { p: AdminGalleryPhoto; className: string }) {
  return p.imagePath ? (
    // eslint-disable-next-line @next/next/no-img-element -- the site's own copy
    <img className={className} src={p.imagePath} alt="" loading="lazy" />
  ) : (
    <span className={className} aria-hidden />
  );
}

/**
 * Gallery (§9.18; desktop 1633:11774, phone 1640:11889), Owner: “30 photos · 28 showing · 4 on Home”, ON HOME (the
 * four picks in order — drag or the arrow keys; an empty slot “Newest photo fills this”), ALL PHOTOS in gallery order
 * (⠿ drag or the arrow keys), each with its Showing / Hidden tag and the star “On Home”; Show 20 more. Every change
 * saves at once. Add photos (new ones go to the top, hidden, the first opens to edit) and Edit → Edit photo (the
 * right panel; on the phone its own screen, ?edit={id}).
 */
export function GalleryScreen({
  initial,
  editing,
  notice: told,
  direct,
}: {
  initial: AdminGalleryPhoto[];
  /** The photo open in Edit photo (?edit=), or null: “Choose a photo to edit”. */
  editing: number | null;
  notice: string | null;
  direct: BlobMode;
}) {
  const router = useRouter();
  const [list, setList] = useState(initial);
  const [adding, setAdding] = useState<string | null>(null);
  const addPicker = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState(GALLERY_ADMIN_PAGE);
  const [notice, setNotice] = useState<"full" | null>(null);
  const [line, setLine] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const open = list.find((p) => p.id === editing) ?? null;

  // Add photos: one after the other; each goes to the top, hidden; then the first new one opens to edit.
  const addPhotos = async (files: File[]) => {
    setLine(null);
    const added: number[] = [];
    const refused: string[] = [];
    for (const [i, file] of files.entries()) {
      setAdding(`Uploading ${i + 1} of ${files.length}…`);
      const r = await upload(file, 0, direct, "gallery");
      if (r.gallery) added.push(r.gallery.id);
      else refused.push(`${file.name}: ${r.words ?? AGAIN}`);
    }
    setAdding(null);
    if (added.length) {
      await galleryChangedAction();
      router.replace(
        `/admin/gallery?edit=${added.at(-1)}&added=${added.length}&at=${Date.now()}`,
      );
    }
    if (refused.length) setLine(refused.join(" "));
  };

  const picks = list
    .filter((p) => p.homeOrder !== null)
    .sort((a, b) => a.homeOrder! - b.homeOrder!);
  const visible = list.slice(0, shown);
  const fail = (kind: string) =>
    setLine(
      kind === "signed-out" ? SIGNED_OUT : kind === "changed" ? CHANGED : AGAIN,
    );

  // ALL PHOTOS: the visible rows reordered; saved half a second after the last move.
  const reorderAll = (nextVisible: AdminGalleryPhoto[]) => {
    const before = list;
    const next = [...nextVisible, ...list.slice(shown)];
    setList(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const r = await reorderGalleryAction(next.map((p) => p.id));
      if (r.kind === "saved") setSaid("Order saved.");
      else {
        setList(before);
        fail(r.kind);
      }
    }, 500);
  };
  const order = useReorder(visible, reorderAll, (p) => p.caption);

  // ON HOME: a pick moved to another place.
  const movePick = async (id: number, to: number) => {
    const from = picks.findIndex((p) => p.id === id);
    if (to < 0 || to >= picks.length || from === to) return;
    const next = [...picks];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    const before = list;
    setList((all) =>
      all.map((p) => {
        const i = next.findIndex((n) => n.id === p.id);
        return i < 0 ? p : { ...p, homeOrder: i + 1 };
      }),
    );
    requestAnimationFrame(() =>
      document.getElementById(`pick-move-${id}`)?.focus(),
    );
    const r = await reorderHomeAction(next.map((p) => p.id));
    if (r.kind === "saved") setSaid(`Moved to ${to + 1} of ${next.length}.`);
    else {
      setList(before);
      fail(r.kind);
    }
  };
  const dragPick = (e: React.PointerEvent, id: number) => {
    e.preventDefault();
    let target = id;
    const move = (ev: PointerEvent) => {
      const el = document
        .elementFromPoint(ev.clientX, ev.clientY)
        ?.closest("[data-pick]") as HTMLElement | null;
      if (el) target = Number(el.dataset.pick);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (target !== id)
        void movePick(
          id,
          picks.findIndex((p) => p.id === target),
        );
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const star = async (p: AdminGalleryPhoto) => {
    setLine(null);
    const r = await toggleHomeAction(p.id);
    if (r.kind === "added") {
      setList((all) =>
        all.map((x) =>
          x.id === p.id ? { ...x, homeOrder: picks.length + 1 } : x,
        ),
      );
      setSaid(`${p.caption} is on Home.`);
    } else if (r.kind === "removed") {
      const rest = picks.filter((x) => x.id !== p.id).map((x) => x.id);
      setList((all) =>
        all.map((x) =>
          x.id === p.id
            ? { ...x, homeOrder: null }
            : rest.includes(x.id)
              ? { ...x, homeOrder: rest.indexOf(x.id) + 1 }
              : x,
        ),
      );
      setNotice(null);
      setSaid(`${p.caption} is off Home.`);
    } else if (r.kind === "full") setNotice("full");
    else if (r.kind === "hidden") setLine(GALLERY_WORDS.hidden);
    else fail(r.kind === "gone" ? "changed" : r.kind);
  };

  return (
    <>
      <div className={styles.head} data-editing={open ? "" : undefined}>
        <div>
          <h1 className={styles.title}>Gallery</h1>
          <p className={styles.subtitle}>{galleryHeader(list)}</p>
        </div>
        <input
          ref={addPicker}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/heic,image/heif,.heic,.heif"
          hidden
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (files.length) void addPhotos(files);
          }}
        />
        <Button
          className={styles.add}
          busy={adding !== null}
          busyLabel="Uploading"
          onClick={() => addPicker.current?.click()}
        >
          Add photos
        </Button>
      </div>
      {adding && (
        <p className={styles.hint} role="status">
          {adding}
        </p>
      )}
      {told && !line && (
        <p className={styles.saved} role="status">
          {told}
        </p>
      )}
      <p className="visually-hidden" role="status">
        {said}
      </p>

      {list.length === 0 ? (
        <p className={styles.empty}>No photos yet</p>
      ) : (
        <div className={styles.columns} data-editing={open ? "" : undefined}>
          <div className={styles.main}>
            <section className={styles.card} aria-labelledby="on-home">
              <div className={styles.cardHead}>
                <h2 id="on-home" className={styles.eyebrow}>
                  On Home
                </h2>
                <span className={styles.meta}>
                  <span className={styles.wide}>Drag to change the order</span>
                  <span className={styles.narrow}>
                    Hold and drag to reorder
                  </span>
                </span>
              </div>
              <ol className={styles.picks}>
                {Array.from({ length: HOME_PICKS }, (_, i) => {
                  const p = picks[i];
                  return p ? (
                    <li key={p.id} className={styles.pick} data-pick={p.id}>
                      <span className={styles.pickPhoto}>
                        <Thumb p={p} className={styles.pickImg} />
                        <span className={styles.badge} aria-hidden>
                          {i + 1}
                        </span>
                      </span>
                      <span className={styles.pickLine}>
                        <button
                          type="button"
                          id={`pick-move-${p.id}`}
                          className={styles.pickHandle}
                          aria-label={`Move ${p.caption} — ${i + 1} of ${picks.length} on Home`}
                          onPointerDown={(e) => dragPick(e, p.id)}
                          onKeyDown={(e) => {
                            const by =
                              e.key === "ArrowLeft" || e.key === "ArrowUp"
                                ? -1
                                : e.key === "ArrowRight" ||
                                    e.key === "ArrowDown"
                                  ? 1
                                  : 0;
                            if (!by) return;
                            e.preventDefault();
                            void movePick(p.id, i + by);
                          }}
                        >
                          <Grip />
                        </button>
                        <span className={styles.pickCaption}>{p.caption}</span>
                      </span>
                    </li>
                  ) : (
                    <li key={`empty-${i}`} className={styles.pick}>
                      <span
                        className={`${styles.pickPhoto} ${styles.pickEmpty}`}
                      >
                        <span className={styles.badge} aria-hidden>
                          {i + 1}
                        </span>
                      </span>
                      <span className={styles.pickCaption}>
                        Newest photo fills this
                      </span>
                    </li>
                  );
                })}
              </ol>
              <p className={styles.hint}>
                The Home page shows these four under ‘Special idea?’. Fewer than
                four? The newest photos fill the gaps.
              </p>
            </section>

            <h2 className={styles.section}>All photos</h2>
            <p className={styles.hint}>
              <span className={styles.wide}>
                In gallery order — drag ⠿ to change it. The gallery page shows
                them in this order.
              </span>
              <span className={styles.narrow}>
                In gallery order — drag ⠿ to change it.
              </span>
            </p>
            {notice === "full" && (
              <div className={styles.notice} role="alert">
                <p className={styles.noticeTitle}>Home is full</p>
                <p className={styles.noticeText}>{GALLERY_WORDS.full}</p>
              </div>
            )}
            {line && (
              <p className={styles.alert} role="alert">
                {line}
              </p>
            )}
            <ol className={styles.rows}>
              {visible.map((p, i) => (
                <li key={p.id} ref={order.row(i)} className={styles.row}>
                  <button
                    type="button"
                    id={`photo-move-${p.id}`}
                    className={styles.handle}
                    {...order.handle(i, () => `photo-move-${p.id}`)}
                  >
                    <Grip />
                  </button>
                  <Thumb p={p} className={styles.thumb} />
                  <span className={styles.text}>
                    <span className={styles.caption}>
                      {p.caption || "No caption yet"}
                    </span>
                    <span className={styles.occasion}>
                      {occasionWords(p.occasion)}
                    </span>
                  </span>
                  <span
                    className={styles.tag}
                    data-showing={p.showing ? "" : undefined}
                  >
                    {p.showing ? "Showing" : "Hidden"}
                  </span>
                  <button
                    type="button"
                    className={styles.star}
                    aria-pressed={p.homeOrder !== null}
                    aria-label={`${p.caption}: on Home`}
                    onClick={() => void star(p)}
                  >
                    <span aria-hidden>{p.homeOrder !== null ? "★" : "☆"}</span>{" "}
                    On Home
                  </button>
                  <Link
                    href={`/admin/gallery?edit=${p.id}`}
                    className={styles.editLink}
                    aria-label={`Edit ${p.caption || "this photo"}`}
                    aria-current={p.id === editing ? "true" : undefined}
                    scroll={false}
                  >
                    Edit
                  </Link>
                </li>
              ))}
            </ol>
            {shown < list.length && (
              <div className={styles.more}>
                <Button
                  variant="outline"
                  onClick={() => setShown((n) => n + GALLERY_ADMIN_PAGE)}
                >
                  Show 20 more
                </Button>
                <span className={styles.meta}>
                  {Math.min(shown, list.length)} of {list.length} shown
                </span>
              </div>
            )}
          </div>
          <aside className={styles.side}>
            {open ? (
              <EditPhoto
                key={JSON.stringify(open)}
                photo={open}
                slot={open.homeOrder}
                direct={direct}
              />
            ) : (
              <div className={styles.choose}>
                <p className={styles.eyebrow}>Edit photo</p>
                <p className={styles.hint}>Choose a photo to edit.</p>
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
