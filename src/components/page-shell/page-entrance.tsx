"use client";

import { usePathname } from "next/navigation";
import { Component, useEffect, useLayoutEffect, useRef } from "react";
import {
  copyOldPage,
  dropHeld,
  endGlide,
  gliding,
  holdFocus,
  lateToTop,
  notePath,
  notePopState,
  pageChangeOver,
  runEntrance,
  stickUnderHeader,
  takeHeld,
  takeNotes,
  uncoverPage,
  wouldEnter,
} from "@/motion/page-entrance";
import { jumpsBlank, putInPlace } from "@/motion/page-change";
import { keepTitle } from "./provisional-title";

/**
 * What the new page opens with: `show` puts the old page's copy on screen (null: held at its click, the copy is on
 * screen already); `enters`: the new page rises over it.
 */
type Show = {
  show: ((frame: HTMLElement) => unknown) | null;
  enters: boolean;
};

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
    if (takeHeld()) return { show: null, enters: this.props.enters };
    if (!this.props.enters) return null;
    // Not held (the router changed the page by itself): the copy now.
    const content = document.querySelector<HTMLElement>("[data-page-content]");
    if (!content) return null;
    const header = document.querySelector("[data-site-header]");
    try {
      const show = copyOldPage(
        content,
        header?.getBoundingClientRect().bottom ?? 0,
      );
      holdFocus(); // (as a held page change's: page-entrance.ts hold)
      return { show, enters: true };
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
 * (menu, Back), and decides as the new page renders whether it rises in. If so, the old page's still copy is on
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
      dropHeld(undefined, true); // Back or Forward while a page change was held: that one is let go
    };
    window.addEventListener("popstate", onPop, true);
    return () => window.removeEventListener("popstate", onPop, true);
  }, []);

  // The tab never reads empty while a page's title is on its way: watched all the time, and looked at as a new page
  // is put in (before anything else can see the head without one).
  const title = useRef<ReturnType<typeof keepTitle> | null>(null);
  useLayoutEffect(() => {
    const t = keepTitle();
    title.current = t;
    return () => {
      t.stop();
      title.current = null;
    };
  }, []);
  useLayoutEffect(() => title.current?.look(), [pathname]);

  useLayoutEffect(() => {
    const show = copied.current;
    copied.current = null;
    // Any page but the one asked for after a hold (Back, say) stops the page's glide to its top where it is
    // (page-entrance.ts glideUnder); that one comes in under the header as the page glides on (below).
    const glided = gliding();
    if (show?.show !== null) endGlide();
    // A page reached by Back goes where it was left (page-change.ts); the page of a held change let go that comes
    // after all, to its top (page-entrance.ts).
    lateToTop(pathname, putInPlace(glided));
    takeNotes();
    notePath(pathname);
    // A copy is on screen only for a page change that enters (OldPageCopier).
    if (!show) return;
    // Next.js scrolls a new page to its top in a layout effect that runs after this one (a page change the router
    // made by itself): it must find the content in its place, or it scrolls to where the pushed-down content is (the
    // iPhone opened the page half-way down and jumped back at the end, Bohoka's video 2026-12-14). So the rise is set
    // just after this commit's effects, still before the new page is first drawn.
    let cancelled = false;
    queueMicrotask(() => {
      const box = frame.current;
      if (!box) return;
      if (cancelled) {
        box.replaceChildren(); // (cannot happen: another page came within this moment)
        box.style.clipPath = "";
        return;
      }
      // Come while the page still glides to its top under the copy (iPhone, iPad): held right under the header,
      // where it shows at the top, while the page glides on under it.
      if (!show.show && gliding()) {
        const content = document.querySelector<HTMLElement>(
          "[data-page-content]",
        );
        const header = document.querySelector("[data-site-header]");
        if (content)
          stickUnderHeader(
            content,
            header?.getBoundingClientRect().bottom ?? 0,
          );
      }
      if (!show.enters) {
        stop.current = uncoverPage(box);
        return;
      }
      const root = document.documentElement;
      show.show?.(box);
      // The new page goes below the screen at once, out of sight, and rises from there over the copy; nothing else
      // on screen changes (page-change.ts).
      root.dataset.entering = "";
      stop.current = runEntrance(() => {
        delete root.dataset.entering;
        box.replaceChildren();
        box.style.clipPath = "";
        pageChangeOver();
      });
    });
    return () => {
      cancelled = true;
      stop.current();
      stop.current = () => {};
    };
  }, [pathname]);

  useEffect(() => () => stop.current(), []);
  // On the iPhone and iPad the rise starts lower and the old page's copy reaches as far (page-entrance.css: the strip
  // behind Safari's bottom bar). Set once, so the copy's frame never changes size over a page change.
  useEffect(() => {
    if (jumpsBlank()) document.documentElement.dataset.entranceLead = "";
  }, []);
  return (
    <>
      <OldPageCopier
        pathname={pathname}
        enters={enters}
        onCopy={(show) => (copied.current = show)}
      />
      {/* The old page's still copy, while a page change is held and the new page rises over it (empty otherwise).
          The page shell's last part: a page that a whole page load opens with a motion is first drawn once the page
          has come up to here (layout.tsx PAGE_REVEAL). */}
      <div ref={frame} id="page-end" data-entrance-old="" aria-hidden="true" />
    </>
  );
}
