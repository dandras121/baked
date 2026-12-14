"use client";

import { usePathname } from "next/navigation";
import { Component, useEffect, useLayoutEffect, useRef } from "react";
import {
  copyOldPage,
  dropHeld,
  notePath,
  notePopState,
  runEntrance,
  takeHeld,
  takeNotes,
  wouldEnter,
} from "@/motion/page-entrance";
import { pinHeld } from "@/motion/page-change";
import { holdTitle } from "./provisional-title";

/** Puts the old page's copy on screen; `release`: the parts set in the page for the jump to the top (page-change.ts). */
type Show = { show: (frame: HTMLElement) => void; release: (() => void) | null; scroll: number };

/**
 * Takes the old page's copy at its last moment on screen: React calls getSnapshotBeforeUpdate after the new page is
 * ready and before any of it is put in, the old page still as the visitor sees it.
 */
class OldPageCopier extends Component<{
  pathname: string;
  enters: boolean;
  onCopy: (show: Show | null) => void;
}> {
  getSnapshotBeforeUpdate(prev: { pathname: string }): Show | null {
    if (prev.pathname === this.props.pathname) return null;
    // Held at its click (page-entrance.ts holdEntrance): the copy is on screen, the page at its top already.
    const release = takeHeld(this.props.pathname);
    if (release) {
      if (this.props.enters)
        return { show: () => {}, release, scroll: scrollY };
      dropHeld(); // (cannot happen: it was held for an entrance)
      release();
      return null;
    }
    dropHeld(); // another page came: the held one is let go
    if (!this.props.enters) return null;
    // Not held (a button or a form changed the page): the copy now.
    const content = document.querySelector<HTMLElement>("[data-page-content]");
    if (!content) return null;
    const header = document.querySelector("[data-site-header]");
    try {
      const show = copyOldPage(
        content,
        header?.getBoundingClientRect().bottom ?? 0,
      );
      return { show, release: null, scroll: scrollY };
    } catch {
      return null; // the new page then simply appears
    }
  }
  componentDidUpdate(
    prev: { pathname: string },
    _state: unknown,
    show: Show | null,
  ) {
    if (prev.pathname !== this.props.pathname) this.props.onCopy(show);
  }
  render() {
    return null;
  }
}

/**
 * The page entrance (page-entrance.ts; Bohoka 2026-12-13 / 12-14): keeps track of the page shown and the notes
 * (menu, Back), and decides as the new page renders whether it rises in. If so, the old page's still copy goes on
 * screen exactly where the old page was (the frame below), and the new page rises over it (page-entrance.css).
 */
export function PageEntrance() {
  const pathname = usePathname();
  const enters = wouldEnter(pathname);
  const frame = useRef<HTMLDivElement>(null);
  const copied = useRef<Show | null>(null);
  const stop = useRef<() => void>(() => {});

  useEffect(() => {
    const onPop = () => {
      notePopState();
      dropHeld(); // Back or Forward while a page change was held: that one is let go
    };
    window.addEventListener("popstate", onPop, true);
    return () => window.removeEventListener("popstate", onPop, true);
  }, []);

  // The tab never reads empty while the new page's title is on its way.
  useLayoutEffect(() => holdTitle(), [pathname]);

  useLayoutEffect(() => {
    takeNotes();
    notePath(pathname);
    const show = copied.current;
    copied.current = null;
    // A copy is taken only for a page change that enters (OldPageCopier).
    if (!show) return;
    // Next.js scrolls the new page to its top in a layout effect that runs after this one: it must find the content
    // in its place, or it scrolls to where the pushed-down content is (the iPhone opened the page half-way down and
    // jumped back at the end, Bohoka's video 2026-12-14). So the rise is set just after this commit's effects, still
    // before the new page is first drawn.
    let cancelled = false;
    queueMicrotask(() => {
      const box = frame.current;
      if (cancelled || !box) {
        show.release?.();
        return;
      }
      const root = document.documentElement;
      show.show(box);
      // Not held: when the page has just jumped to its top, the parts on screen sit in the page for this frame too
      // (page-change.ts).
      const release =
        show.release ??
        (scrollY !== show.scroll ? pinHeld(scrollY) : () => {});
      delete box.dataset.holding; // the new page rises over the copy
      root.dataset.entering = "";
      stop.current = runEntrance(() => {
        delete root.dataset.entering;
        box.replaceChildren();
        box.style.clipPath = "";
        release();
      });
    });
    return () => {
      cancelled = true;
      stop.current();
      stop.current = () => {};
    };
  }, [pathname]);

  useEffect(() => () => stop.current(), []);
  return (
    <>
      <OldPageCopier
        pathname={pathname}
        enters={enters}
        onCopy={(show) => (copied.current = show)}
      />
      {/* The old page's still copy, while the new page rises over it (empty otherwise). */}
      <div ref={frame} data-entrance-old="" aria-hidden="true" />
    </>
  );
}
