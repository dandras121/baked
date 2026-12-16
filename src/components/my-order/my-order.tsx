"use client";

import NextLink from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import type { LineView } from "@/db/draft-repo";
import { removeFromMyOrder } from "@/app/(site)/order/actions";
import { buttonClasses } from "@/components/ui/button";
import { Overlay } from "@/components/ui/overlay";
import { formatPrice } from "@/lib/money";
import { changePage, PAGE_SETTLED } from "@/motion/page-entrance";
import { isMotionReduced } from "@/motion/reduced-motion";
import { takeSteady } from "@/motion/page-reveal";
import {
  editHref,
  EMPTY_ORDER,
  myOrder,
  ORDER_CHANGED,
  showsButton,
  type MyOrder,
} from "@/lib/my-order";
import styles from "./my-order.module.css";
import { LinkArrow } from "@/components/ui/link-arrow";

/**
 * “My order” (slice 4.2c, Bohoka 2026-11-01): once the order holds a cake, a simple floating button at the bottom
 * left of every public page (Home too; not on the checkout steps). It opens a panel — a dialog, a bottom sheet on
 * touch — with every cake, its price, Edit / Remove, the total and “Continue to date and delivery →”.
 * The order is read from /api/order, so the pages stay static.
 */
export function MyOrderButton() {
  const pathname = usePathname();
  const [order, setOrder] = useState<MyOrder>(EMPTY_ORDER);
  const [open, setOpen] = useState(false);
  // Touch screens (phone and iPad, also in landscape) get the bottom sheet across the whole width (Bohoka 2026-11-04).
  const [kind, setKind] = useState<"sheet" | undefined>(undefined);
  // Each new cake replays the violet pop: the button is drawn afresh (Bohoka 2026-11-04).
  const [seen, setSeen] = useState({ n: 0, pop: 0 });
  // A cake was just added (the cake page's word): while the pop is big it reads “Added to”, then “My order” as it
  // shrinks back (Bohoka 2026-12-16). Not on a pop for any other reason (a page that shows it afresh).
  const [justAdded, setJustAdded] = useState(false);
  const [pending, start] = useTransition();

  // The page before showed the button and the whole page loaded since (page-reveal.ts): the button the first answer
  // brings shows at once, as it was (no pop: it stayed on screen through the page change).
  const steady = useRef(false);
  useEffect(() => {
    if (takeSteady("order")) steady.current = true;
  }, []);
  const holdStill = useCallback((el: HTMLButtonElement | null) => {
    if (!el || !steady.current) return;
    steady.current = false;
    el.dataset.steady = "";
  }, []);

  // Only the newest answer counts: an older, slower one never overwrites it.
  const asked = useRef(0);
  const load = useCallback(async () => {
    const mine = ++asked.current;
    try {
      const r = await fetch("/api/order", { cache: "no-store" });
      const next = (await r.json()) as MyOrder;
      if (r.ok && mine === asked.current) {
        if (!next.lines.length) steady.current = false; // a later first cake pops as usual
        setOrder(next);
      }
    } catch {
      // Offline or the server did not answer: the button keeps what it showed.
      steady.current = false;
    }
  }, []);

  // A panel left open closes on navigation (Continue, Edit): it belongs to the page it was opened on.
  const [shownOn, setShownOn] = useState(pathname);
  if (shownOn !== pathname) {
    setShownOn(pathname);
    setOpen(false);
  }

  // After each navigation the order is read again.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the answer arrives later, from the network
    void load();
  }, [pathname, load]);

  useEffect(() => {
    const again = () => void load();
    // The cake page hands over the order as it is right after Add, so the button (and its pop) follow at once.
    const added = (e: Event) => {
      const lines = (e as CustomEvent<LineView[] | undefined>).detail;
      if (lines) {
        asked.current++;
        setJustAdded(true);
        setOrder(myOrder(lines));
      } else void load();
    };
    window.addEventListener(ORDER_CHANGED, added);
    window.addEventListener("pageshow", again);
    return () => {
      window.removeEventListener(ORDER_CHANGED, added);
      window.removeEventListener("pageshow", again);
    };
  }, [load]);

  // The last 140 px of the page: the button steps aside for the footer's last row (the footer itself never
  // changes, Bohoka 2026-11-01). Over a page change held at its click (html[data-page-held], page-entrance.ts) it
  // stays as it is till the new page sets off: the page goes to its top under the old page's copy, and the button
  // came back for a moment as the old page still showed (Bohoka's video 2026-12-14).
  const [away, setAway] = useState(false);
  useEffect(() => {
    const check = () => {
      if (document.documentElement.hasAttribute("data-page-held")) return;
      setAway(
        window.scrollY + window.innerHeight >
          document.documentElement.scrollHeight - 140,
      );
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    window.addEventListener(PAGE_SETTLED, check);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
      window.removeEventListener(PAGE_SETTLED, check);
    };
  }, [pathname]);

  // When the list scrolls, a part of the next cake always shows at its foot, fading out, so it is clear there is
  // more (Bohoka 2026-12-16: no scroll bar, so the list must not look as if it ended there).
  const list = useRef<HTMLUListElement | null>(null);
  const listRef = useCallback((ul: HTMLUListElement | null) => {
    list.current = ul;
    if (ul) fitList(ul);
  }, []);
  useEffect(() => {
    const refit = () => list.current && fitList(list.current);
    window.addEventListener("resize", refit);
    return () => window.removeEventListener("resize", refit);
  }, []);
  useLayoutEffect(() => {
    if (list.current) fitList(list.current);
  }, [order.lines.length]);

  const n = order.lines.length;
  if (n !== seen.n)
    setSeen({ n, pop: seen.n > 0 && n > seen.n ? seen.pop + 1 : seen.pop });
  if (!showsButton(pathname, n) && !open) return null;

  const remove = (id: number, li: HTMLElement | null) =>
    start(async () => {
      // The box goes while the order is updated (Bohoka 2026-12-16): it swells a touch and fades, then its place
      // closes so the cakes below move up. Reduced motion: at once.
      const out = li && !isMotionReduced() ? vanish(li) : null;
      try {
        const [next] = await Promise.all([removeFromMyOrder(id), out]);
        setOrder(next);
        if (next.lines.some((l) => l.id === id))
          li?.getAnimations().forEach((a) => a.cancel());
        if (next.lines.length === 0) setOpen(false);
      } catch (err) {
        li?.getAnimations().forEach((a) => a.cancel());
        throw err;
      }
    });

  return (
    <>
      {showsButton(pathname, n) && (
        <button
          key={seen.pop}
          ref={holdStill}
          type="button"
          className={styles.button}
          aria-haspopup="dialog"
          data-my-order-button
          data-away={away || undefined}
          data-added={justAdded || undefined}
          onAnimationEnd={(e) => {
            // The pop is over: it rests, so taking “Added to” off does not start another pop.
            e.currentTarget.dataset.rested = "";
            setJustAdded(false);
          }}
          data-pressable
          onClick={() => {
            setKind(
              // Any touch screen (an iPad with a keyboard or trackpad reports a fine pointer, but still has touch).
              window.matchMedia("(any-pointer: coarse)").matches ||
                navigator.maxTouchPoints > 0
                ? "sheet"
                : undefined,
            );
            setOpen(true);
          }}
        >
          My order
          {/* The number of cakes for screen readers only; the button itself says just “My order” (Bohoka). */}
          <span className="visually-hidden">
            , {n === 1 ? "1 cake" : `${n} cakes`}
          </span>
        </button>
      )}
      <Overlay
        open={open}
        onClose={() => setOpen(false)}
        title="Your order"
        kind={kind}
        classNames={{ panel: styles.panel, body: styles.body }}
      >
        <ul
          ref={listRef}
          className={styles.lines}
          aria-busy={pending || undefined}
          onScroll={(e) => markEnd(e.currentTarget)}
        >
          {order.lines.map((l) => (
            <li key={l.id} className={styles.line} data-line={l.id}>
              <div className={styles.text}>
                <p className={styles.name}>{l.name}</p>
                {l.detail && <p className={styles.detail}>{l.detail}</p>}
                {l.message !== null && (
                  <p className={styles.detail}>
                    {l.message ? `“${l.message}”` : "No message"}
                  </p>
                )}
                <div className={styles.actions}>
                  <NextLink
                    href={editHref(l)}
                    className={styles.action}
                    data-pressable
                    onClick={() => setOpen(false)}
                  >
                    Edit<span className="visually-hidden"> {l.name}</span>
                  </NextLink>
                  <button
                    type="button"
                    className={styles.action}
                    data-pressable
                    disabled={pending}
                    onClick={(e) => remove(l.id, e.currentTarget.closest("li"))}
                  >
                    Remove<span className="visually-hidden"> {l.name}</span>
                  </button>
                </div>
              </div>
              <p className={styles.price}>{formatPrice(l.pricePence)}</p>
            </li>
          ))}
        </ul>
        <p className={styles.total}>
          <span>Total</span>
          <span className={styles.totalAmount}>
            {formatPrice(order.totalPence)}
          </span>
        </p>
        <ContinueLink onGo={() => setOpen(false)} />
      </Overlay>
    </>
  );
}

/** The longest the press of Continue is waited for (ms). */
const PRESS_WAIT_MS = 600;

/**
 * “Continue to date and delivery”: its press plays to the end first, then the panel closes and the page changes
 * (Bohoka 2026-12-16, answer B: about 0.3 s later than closing at once). A click with a modifier key (a new tab) is
 * left to the browser; reduced motion goes at once.
 */
function ContinueLink({ onGo }: { onGo: () => void }) {
  const router = useRouter();
  const going = useRef(false);
  return (
    <NextLink
      href="/order/when"
      className={buttonClasses({ block: true })}
      data-pressable
      data-close-late
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
          return;
        e.preventDefault();
        if (going.current) return;
        going.current = true;
        const a = e.currentTarget;
        const go = () => {
          going.current = false;
          onGo();
          changePage(router, "/order/when");
        };
        const running = isMotionReduced()
          ? []
          : a.getAnimations().filter((x) => x.playState === "running");
        if (!running.length) return go();
        void Promise.race([
          Promise.all(running.map((x) => x.finished.catch(() => {}))),
          new Promise((r) => setTimeout(r, PRESS_WAIT_MS)),
        ]).then(go);
      }}
    >
      Continue to date and delivery
      <LinkArrow />
    </NextLink>
  );
}

const EASE = "cubic-bezier(0.2, 0, 0, 1)";

/** A cake's box leaves the order: a small swell and a fade (240 ms), then its place closes (260 ms). */
async function vanish(li: HTMLElement) {
  li.style.pointerEvents = "none";
  await li.animate(
    [
      { opacity: 1, transform: "none" },
      { opacity: 1, transform: "scale(1.03)", offset: 0.3 },
      { opacity: 0, transform: "scale(0.9)" },
    ],
    { duration: 240, easing: EASE, fill: "forwards" },
  ).finished;
  const gap = parseFloat(getComputedStyle(li.parentElement ?? li).rowGap) || 0;
  const cs = getComputedStyle(li);
  li.style.overflow = "hidden";
  await li.animate(
    [
      {
        height: `${li.offsetHeight}px`,
        paddingTop: cs.paddingTop,
        paddingBottom: cs.paddingBottom,
        marginBottom: "0px",
      },
      {
        height: "0px",
        paddingTop: "0px",
        paddingBottom: "0px",
        marginBottom: `${-gap}px`,
      },
    ],
    { duration: 260, easing: EASE, fill: "forwards" },
  ).finished;
}

/** How much of the next cake's box shows at the list's foot when the list scrolls. */
const PEEK = 0.3;

/**
 * Cuts a list that scrolls just inside a cake's box, a part of it showing (PEEK), never between two boxes; the CSS
 * height (46dvh) stays the most it may take. Measured on the layout (offsetTop), so the panel's pop does not count.
 */
function fitList(ul: HTMLUListElement) {
  // Not drawn yet (the modal opens a moment after the list is put in): measured on the next frame.
  if (!ul.getClientRects().length) {
    requestAnimationFrame(() => {
      if (ul.isConnected && ul.getClientRects().length) fitList(ul);
    });
    return;
  }
  ul.style.maxHeight = "";
  const cap = ul.clientHeight;
  const more = ul.scrollHeight > cap + 1;
  ul.toggleAttribute("data-more", more);
  if (more) {
    let cut = 0;
    let peek = 0;
    for (const li of ul.children as HTMLCollectionOf<HTMLElement>) {
      const end = li.offsetTop + li.offsetHeight * PEEK;
      if (end > cap) break;
      cut = end;
      peek = li.offsetHeight * PEEK;
    }
    if (cut) {
      ul.style.maxHeight = `${Math.round(cut)}px`;
      ul.style.setProperty("--peek", `${Math.round(peek)}px`);
    }
  }
  markEnd(ul);
}

/** Scrolled to the end: the foot no longer fades (there is nothing more below). */
function markEnd(ul: HTMLElement) {
  ul.toggleAttribute(
    "data-end",
    ul.scrollTop + ul.clientHeight >= ul.scrollHeight - 1,
  );
}
