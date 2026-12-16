"use client";

import NextLink from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import styles from "./button.module.css";

export type ButtonVariant = "solid" | "outline" | "secondary" | "text";
/** md: 50 px (151–600 wide) · card: “View” 88 × 47 · compact: dialog buttons 32 (phone 34) · sm: “Cookie preferences” 131 × 28. */
export type ButtonSize = "md" | "card" | "compact" | "sm";

type CommonProps = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Full width (phone 354 × 46). */
  block?: boolean;
  children: ReactNode;
  className?: string;
};

type ButtonProps = CommonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children"> & {
    /** UI-03: the label swaps and a spinner turns; shown at least 600 ms so it never flashes. */
    busy?: boolean;
    busyLabel?: string;
    /** Done (Bohoka 2026-12-16): the busy label gives way to a hand-drawn tick that pops in; `doneLabel` is its name. */
    done?: boolean;
    doneLabel?: string;
    /** A cross instead of the tick when the action did not go through (Bohoka 2026-12-16: the sixth cake). */
    doneMark?: "tick" | "cross";
  };

export const MIN_BUSY_MS = 600;

/** The class list of a button look, for controls that must be another element (e.g. a link with a click handler). */
export function buttonClasses(look: Omit<CommonProps, "children">) {
  return classes({ ...look, children: null });
}

function classes({
  variant = "solid",
  size = "md",
  block,
  className = "",
}: CommonProps) {
  return [
    styles.button,
    styles[variant],
    styles[size],
    block ? styles.block : "",
    "hit-44",
    className,
  ].join(" ");
}

/** Keeps `busy` on for at least MIN_BUSY_MS after it turned on (UI-03). */
function useMinimumBusy(busy: boolean): boolean {
  const [previous, setPrevious] = useState(busy);
  const [holding, setHolding] = useState(false);
  const since = useRef(0);
  if (busy !== previous) {
    setPrevious(busy);
    if (!busy) setHolding(true);
  }
  useEffect(() => {
    if (busy) since.current = performance.now();
  }, [busy]);
  useEffect(() => {
    if (!holding) return;
    const left = Math.max(0, MIN_BUSY_MS - (performance.now() - since.current));
    const timer = setTimeout(() => setHolding(false), left);
    return () => clearTimeout(timer);
  }, [holding]);
  return busy || holding;
}

export function Button({
  variant,
  size,
  block,
  className,
  children,
  busy = false,
  busyLabel,
  done = false,
  doneLabel,
  doneMark = "tick",
  type = "button",
  disabled,
  onClick,
  ...rest
}: ButtonProps) {
  const showBusy = useMinimumBusy(busy);
  return (
    <button
      {...rest}
      type={type}
      className={classes({ variant, size, block, className, children })}
      data-pressable
      disabled={disabled}
      aria-busy={(showBusy && !done) || undefined}
      aria-disabled={showBusy || done || undefined}
      data-done={done || undefined}
      onClick={showBusy || done ? undefined : onClick}
    >
      {done ? (
        <>
          <span className={styles.leaving} aria-hidden>
            <span className={styles.spinner} />
            <span>{busyLabel ?? children}</span>
          </span>
          <span className={styles.doneTick} aria-hidden>
            {doneMark === "cross" ? <DoneCross /> : <DoneTick />}
          </span>
          <span className="visually-hidden">{doneLabel}</span>
        </>
      ) : showBusy ? (
        <>
          <span className={styles.spinner} aria-hidden />
          <span>{busyLabel ?? children}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}

type ButtonLinkProps = CommonProps & {
  href: string;
  external?: boolean;
  /** false keeps the scroll position (e.g. Show 20 more). */
  scroll?: boolean;
};

/** A link that looks like a button (e.g. “Start an enquiry”). */
export function ButtonLink({
  href,
  external,
  scroll,
  children,
  ...look
}: ButtonLinkProps) {
  const className = classes({ ...look, children });
  if (external) {
    return (
      <a
        href={href}
        className={className}
        data-pressable
        target="_blank"
        rel="noopener"
      >
        {children}
      </a>
    );
  }
  return (
    <NextLink href={href} className={className} data-pressable scroll={scroll}>
      {children}
    </NextLink>
  );
}

/** The tick of a finished button: the same hand-drawn tick as the mascot's eyes (public/brand/logo-mark-tick.svg). */
function DoneTick() {
  return (
    <svg viewBox="-10 -12 22 21" focusable="false">
      <path
        fill="currentColor"
        d="M-9 1-7-3-5-2-2.5 1.5 2-4 4-7 8-11 11-11 10-8 6-3 3 2 0 7-3 8-5 6-7 4Z"
      />
    </svg>
  );
}

/** The cross of a button whose action did not go through: the same hand-drawn cross as the mascot's eyes (logo-mark-x-peek.svg). */
function DoneCross() {
  return (
    <svg viewBox="-11 -12 23 23" focusable="false" data-mark="cross">
      <path
        fill="currentColor"
        d="M-9.1-7.9-5.5-2.7-1.7 2.2 3.1 6.1 8.2 9.8 10.6 9.6 10.8 7.2 6.3 2.9 2-1.5-2.5-5.7-6.9-10.1-8.9-9.9Z"
      />
      <path
        fill="currentColor"
        d="M7.2-10.7 3.2-5.9-.9-1.3-4.9 3.5-9.1 8-8.8 9.9-6.9 10-1.9 6.1 2.8 2 6.5-3 9.8-8.3 9.5-10.6Z"
      />
    </svg>
  );
}
