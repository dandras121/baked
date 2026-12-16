// ANIM-07 (pressables) and ANIM-05 (writable fields) for the whole public site, by one delegated listener.
// Mark elements in markup: data-pressable (= button), "nav", "row", "fold", "card", "picture"; fields: data-writable on the field box.
// For "nav", "row" and "fold" only the child [data-pressable-content] scales (§7E). Actions stay on the native click,
// which browsers fire on release inside the element.
import {
  CANCEL_EASING,
  CANCEL_MS,
  rowsFor,
  startFrom,
  toKeyframes,
  type Input,
  type Kind,
  type Part,
} from "./scale-rows";
import { isMotionReduced } from "./reduced-motion";

const SELECTOR = "[data-pressable], [data-writable]";
const MOVE_CANCEL_PX = 10;

type Press = { el: HTMLElement; input: Input; x: number; y: number };

const running = new WeakMap<HTMLElement, Animation>();
/** Targets resting or heading above 1.00: checked on every mouse move, so none can stay grown (Bohoka 2026-12-11). */
const grown = new Set<HTMLElement>();
/** How much of its growth a target may show, and from which point, so it stays on screen (Bohoka 2026-12-11). */
type Fit = { share: number; origin: string };
const fits = new WeakMap<HTMLElement, Fit>();
const FIT_MARGIN = 2;

function kindOf(el: HTMLElement): Kind {
  if (el.hasAttribute("data-writable")) return "field";
  const v = el.dataset.pressable;
  return v === "nav" ||
    v === "row" ||
    v === "fold" ||
    v === "card" ||
    v === "picture"
    ? v
    : "button";
}

function targetOf(el: HTMLElement): HTMLElement {
  // A pressable card scales itself, never the content of a button inside it.
  if (el.dataset.pressable === "card") return el;
  // The cake page's picture: its frame grows, not the photo inside it (which the frame would clip).
  if (el.dataset.pressable === "picture")
    return el.closest<HTMLElement>("[data-picture-frame]") ?? el;
  return el.querySelector<HTMLElement>("[data-pressable-content]") ?? el;
}

function currentScale(target: HTMLElement): number {
  const m = getComputedStyle(target).transform;
  if (!m || m === "none") return 1;
  const a = /matrix\(([^,]+)/.exec(m);
  return a ? parseFloat(a[1]) : 1;
}

function isDisabled(el: HTMLElement): boolean {
  return el.matches(":disabled, [aria-disabled='true'], [aria-busy='true']");
}

/**
 * While it grows, shrinks or stays grown, an element is drawn on its own layer: painted into the page in between, it
 * left trails of its edges on some desktop GPUs (Bohoka 2026-11-04). Back at its size it returns to the page a moment
 * later: kept on its own layer for good, its words lost the screen's sharp text smoothing and sat between pixels, and
 * looked blurred on Windows screens (Bohoka 2026-12-16). The layer is asked for as one that may fade (opacity), not
 * one that may move: a moving one is drawn once at its resting size and stretched as it grows, so the grown words
 * were blurred (measured: as sharp as words drawn with the page this way, a quarter less sharp the other way).
 */
const LAYER_LINGER_MS = 400;
const lingering = new WeakMap<HTMLElement, number>();

function keepLayer(target: HTMLElement) {
  clearTimeout(lingering.get(target));
  lingering.delete(target);
  target.style.willChange = "opacity";
}

function dropLayerSoon(target: HTMLElement) {
  clearTimeout(lingering.get(target));
  lingering.set(
    target,
    window.setTimeout(() => {
      lingering.delete(target);
      if (running.has(target) || target.style.transform) return;
      target.style.willChange = "";
    }, LAYER_LINGER_MS),
  );
}

function settle(target: HTMLElement, scale: number) {
  const resting = Math.abs(scale - 1) < 1e-3;
  target.style.transform = resting ? "" : `scale(${scale})`;
  if (resting) {
    fits.delete(target);
    target.style.transformOrigin = "";
    dropLayerSoon(target);
  } else keepLayer(target);
  if (scale > 1) target.setAttribute("data-raised", "");
  else target.removeAttribute("data-raised");
}

function play(
  target: HTMLElement,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
  end: number,
) {
  running.get(target)?.cancel();
  if (end > 1) grown.add(target);
  else grown.delete(target);
  if (isMotionReduced()) {
    settle(target, 1);
    return;
  }
  keepLayer(target);
  target.setAttribute("data-raised", "");
  const animation = target.animate(keyframes, { fill: "forwards", ...options });
  running.set(target, animation);
  animation.onfinish = () => {
    settle(target, end);
    animation.cancel();
    running.delete(target);
  };
}

/** Room on one axis: grow `need` px in total with `low` / `high` px free on the two sides. */
export function fitAxis(need: number, low: number, high: number) {
  if (need <= 0 || low + high >= need) {
    // All of it: from the middle when both sides have room, else shifted towards the roomier side.
    const lo = need > 0 ? Math.max(0, 1 - high / need) : 0.5;
    const hi = need > 0 ? Math.min(1, low / need) : 0.5;
    return { share: 1, at: Math.min(hi, Math.max(lo, 0.5)) };
  }
  const room = Math.max(0, low + high);
  return { share: room / need, at: room ? low / room : 0.5 };
}

/**
 * Grown, an element stays inside the screen and inside every box that clips it (Bohoka 2026-12-11: a wide
 * button or an edge-to-edge card ran off the screen). Measured from rest; kept until it is back at rest.
 */
function fitOf(target: HTMLElement, peak: number): Fit {
  const known = fits.get(target);
  if (known) return known;
  const fit: Fit = { share: 1, origin: "" };
  if (peak <= 1 || Math.abs(currentScale(target) - 1) > 1e-3) return fit;
  const r = target.getBoundingClientRect();
  if (!r.width || !r.height) return fit;
  const vw = target.ownerDocument.documentElement.clientWidth;
  // Free room per side; a side already beyond its edge (a card half scrolled out of a row) does not count.
  const side = { l: r.left, r: vw - r.right, t: Infinity, b: Infinity };
  for (
    let a = target.parentElement;
    a && a !== target.ownerDocument.body;
    a = a.parentElement
  ) {
    const cs = getComputedStyle(a);
    const clipX = cs.overflowX !== "visible";
    const clipY = cs.overflowY !== "visible";
    if (!clipX && !clipY) continue;
    const c = a.getBoundingClientRect();
    if (clipX) {
      side.l = Math.min(side.l, r.left - c.left);
      side.r = Math.min(side.r, c.right - r.right);
    }
    if (clipY) {
      side.t = Math.min(side.t, r.top - c.top);
      side.b = Math.min(side.b, c.bottom - r.bottom);
    }
  }
  const room = (v: number) =>
    v < -0.5 ? Infinity : Math.max(0, v - FIT_MARGIN);
  const x = fitAxis(r.width * (peak - 1), room(side.l), room(side.r));
  const y = fitAxis(r.height * (peak - 1), room(side.t), room(side.b));
  fit.share = Math.min(x.share, y.share);
  if (x.at !== 0.5 || y.at !== 0.5)
    fit.origin = `${x.at * 100}% ${y.at * 100}%`;
  fits.set(target, fit);
  target.style.transformOrigin = fit.origin;
  return fit;
}

/** The largest scale a kind reaches with this input (hover or the release overshoot). */
function peakOf(kind: Kind, input: Input): number {
  let peak = 1;
  for (const part of ["hoverIn", "release"] as const)
    for (const [, v] of rowsFor(kind, part, input) ?? [])
      peak = Math.max(peak, v);
  return peak;
}

function runPart(el: HTMLElement, part: Part, input: Input) {
  const target = targetOf(el);
  const kind = kindOf(el);
  const full = rowsFor(kind, part, input);
  const { share } = fitOf(target, peakOf(kind, input));
  const rows =
    full && share < 1
      ? full.map(([t, v]) => [t, v > 1 ? 1 + (v - 1) * share : v] as const)
      : full;
  const from = currentScale(target);
  if (!rows) {
    play(
      target,
      [{ transform: `scale(${from})` }, { transform: "scale(1)" }],
      { duration: 1 },
      1,
    );
    return;
  }
  const shaped = startFrom(rows, from);
  const { keyframes, duration } = toKeyframes(shaped);
  play(
    target,
    keyframes,
    { duration, easing: "linear" },
    shaped[shaped.length - 1][1],
  );
}

/** Back to rest (1.00), or to hover size when a mouse is still on it (§7E Cancel). */
function cancel(el: HTMLElement, input: Input, pointerOn: boolean) {
  const target = targetOf(el);
  const kind = kindOf(el);
  const to =
    input === "mouse" &&
    pointerOn &&
    !(kind === "field" && el.matches(":focus-within"))
      ? 1 +
        (rowsFor(kind, "hoverIn", "mouse")!.at(-1)![1] - 1) *
          fitOf(target, peakOf(kind, "mouse")).share
      : 1;
  play(
    target,
    [
      { transform: `scale(${currentScale(target)})` },
      { transform: `scale(${to})` },
    ],
    { duration: CANCEL_MS, easing: CANCEL_EASING },
    to,
  );
}

// Hover follows the input of the event itself (A§1.9): a mouse, trackpad or pen sends pointerType "mouse" / "pen".
// A media query is not used, because a tablet with a trackpad (iPad + Magic Keyboard) reports a coarse pointer.
const isHoverInput = (e: PointerEvent) =>
  e.pointerType === "mouse" || e.pointerType === "pen";
const closest = (node: EventTarget | null) =>
  node instanceof Element
    ? // The admin has no motion beyond focus and hover states (§9.1, Decided D10).
      node.closest("[data-no-motion]")
      ? null
      : (node.closest(SELECTOR) as HTMLElement | null)
    : null;

export function installInteractions(doc: Document = document): () => void {
  let press: Press | null = null;
  let keyboardFocus = false;
  const win = doc.defaultView ?? window;

  /** Held grown by the keyboard: Tab focus is hover (A§1.9); fields never stay grown while focused (§7C). */
  const keyboardHeld = (el: HTMLElement) =>
    keyboardFocus &&
    kindOf(el) !== "field" &&
    (el.matches(":focus-visible") || !!el.querySelector(":focus-visible"));

  // Self-healing hover (Bohoka 2026-12-11): a grown element whose cursor has gone — covered by a dialog, moved
  // or scrolled away under a still cursor, the cursor out of the window — shrinks back on the next check,
  // whichever events the browser did or did not send.
  const shrink = (all: boolean) => {
    for (const target of [...grown]) {
      const el = target.isConnected
        ? (target.closest(SELECTOR) as HTMLElement | null)
        : null;
      if (!el) {
        grown.delete(target);
        continue;
      }
      if (press?.el === el || keyboardHeld(el)) continue;
      if (!all && el.matches(":hover")) continue;
      runPart(el, "hoverOut", "mouse");
    }
  };
  let frame = 0;
  const check = () => {
    if (frame || !grown.size) return;
    frame = win.requestAnimationFrame(() => {
      frame = 0;
      shrink(false);
    });
  };
  let later = 0;
  const checkSoon = () => {
    check();
    win.clearTimeout(later);
    // After a click a dialog may open or close under a cursor that does not move.
    later = win.setTimeout(check, 400);
  };
  const shrinkAll = () => shrink(true);
  const onLeave = (e: PointerEvent) => {
    if (!e.relatedTarget && isHoverInput(e)) shrinkAll();
  };
  const onHidden = () => {
    if (doc.visibilityState === "hidden") shrinkAll();
  };
  // A page restored from the back-forward cache starts with nothing pressed and nothing grown.
  const onShow = (e: PageTransitionEvent) => {
    if (!e.persisted) return;
    press = null;
    for (const target of [...grown]) {
      running.get(target)?.cancel();
      running.delete(target);
      grown.delete(target);
      settle(target, 1);
    }
  };

  const onPointerOver = (e: PointerEvent) => {
    const el = closest(e.target);
    if (!el || !isHoverInput(e) || isDisabled(el)) return;
    if (el.contains(e.relatedTarget as Node | null)) return;
    if (press?.el === el) return;
    if (kindOf(el) === "field" && el.matches(":focus-within")) return;
    // A picture grows only when the cursor really moves onto it, not when a new page appears under a still
    // cursor (the card's picture has just landed there, card-to-page).
    if (kindOf(el) === "picture") return;
    runPart(el, "hoverIn", "mouse");
  };

  let cursor: { x: number; y: number } | null = null;
  const onPictureMove = (e: PointerEvent) => {
    const moved = !cursor || cursor.x !== e.clientX || cursor.y !== e.clientY;
    cursor = { x: e.clientX, y: e.clientY };
    if (!moved || !isHoverInput(e) || press) return;
    const el = closest(e.target);
    if (!el || kindOf(el) !== "picture" || isDisabled(el)) return;
    if (grown.has(targetOf(el))) return;
    runPart(el, "hoverIn", "mouse");
  };

  const onPointerOut = (e: PointerEvent) => {
    const el = closest(e.target);
    if (
      !el ||
      e.pointerType === "touch" ||
      el.contains(e.relatedTarget as Node | null)
    )
      return;
    if (press?.el === el) return; // decided on release
    if (kindOf(el) === "field" && el.matches(":focus-within")) return;
    if (keyboardHeld(el)) return; // still keyboard-hovered
    runPart(el, "hoverOut", "mouse");
  };

  const onPointerDown = (e: PointerEvent) => {
    const el = closest(e.target);
    if (!el || e.button !== 0 || isDisabled(el)) return;
    const input: Input = e.pointerType === "touch" ? "touch" : "mouse";
    if (
      kindOf(el) === "field" &&
      input === "mouse" &&
      el.matches(":focus-within")
    )
      return; // typing: stays 1.00
    press = { el, input, x: e.clientX, y: e.clientY };
    runPart(el, "press", input);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!press || press.input !== "touch") return;
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > MOVE_CANCEL_PX) {
      cancel(press.el, "touch", false);
      press = null;
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!press) return;
    const { el, input } = press;
    press = null;
    const hit = doc.elementFromPoint(e.clientX, e.clientY);
    if (hit && el.contains(hit)) runPart(el, "release", input);
    else cancel(el, input, false);
  };

  const onPointerCancel = () => {
    if (!press) return;
    cancel(press.el, press.input, false);
    press = null;
  };

  // Keyboard: Tab focus = hover in, blur = hover out (pressables only; fields do not scale, §7C).
  const onKeyDownCapture = (e: KeyboardEvent) => {
    if (e.key === "Tab") keyboardFocus = true;
    const el = closest(e.target);
    if (
      !el ||
      e.repeat ||
      kindOf(el) === "field" ||
      (e.key !== " " && e.key !== "Enter")
    )
      return;
    if (isDisabled(el)) return;
    runPart(el, "press", "mouse");
  };
  const onKeyUp = (e: KeyboardEvent) => {
    const el = closest(e.target);
    if (!el || kindOf(el) === "field" || (e.key !== " " && e.key !== "Enter"))
      return;
    if (isDisabled(el)) return;
    runPart(el, "release", "mouse");
  };
  const onFocusIn = (e: FocusEvent) => {
    const el = closest(e.target);
    if (!el || isDisabled(el)) return;
    if (kindOf(el) === "field") {
      // ANIM-05: no 110 % while typing (a field hovered, then reached with Tab).
      if (currentScale(targetOf(el)) > 1.001 && !press)
        runPart(el, "hoverOut", "mouse");
      return;
    }
    if (keyboardFocus && (e.target as Element).matches(":focus-visible"))
      runPart(el, "hoverIn", "mouse");
  };
  const onFocusOut = (e: FocusEvent) => {
    const el = closest(e.target);
    if (
      !el ||
      kindOf(el) === "field" ||
      el.contains(e.relatedTarget as Node | null)
    )
      return;
    if (el.matches(":hover")) return; // the cursor is still on it
    if (currentScale(targetOf(el)) !== 1) runPart(el, "hoverOut", "mouse");
  };
  const onPointerAny = () => {
    keyboardFocus = false;
  };

  const onMove = (e: PointerEvent) => {
    if (isHoverInput(e)) check();
  };

  const listeners: [string, EventListener, boolean][] = [
    ["pointermove", onMove as EventListener, true],
    ["pointerover", onMove as EventListener, true],
    ["pointerout", onLeave as EventListener, true],
    ["click", checkSoon, true],
    ["keyup", checkSoon, true],
    ["visibilitychange", onHidden, false],
    ["pointerover", onPointerOver as EventListener, false],
    ["pointerout", onPointerOut as EventListener, false],
    ["pointerdown", onPointerAny, true],
    ["pointerdown", onPointerDown as EventListener, false],
    ["pointermove", onPointerMove as EventListener, false],
    ["pointermove", onPictureMove as EventListener, false],
    ["pointerup", onPointerUp as EventListener, false],
    ["pointercancel", onPointerCancel, false],
    ["scroll", onPointerCancel, true],
    ["keydown", onKeyDownCapture as EventListener, true],
    ["keyup", onKeyUp as EventListener, false],
    ["focusin", onFocusIn as EventListener, false],
    ["focusout", onFocusOut as EventListener, false],
  ];
  for (const [type, fn, capture] of listeners)
    doc.addEventListener(type, fn, capture);
  win.addEventListener("blur", shrinkAll);
  win.addEventListener("pageshow", onShow);
  return () => {
    for (const [type, fn, capture] of listeners)
      doc.removeEventListener(type, fn, capture);
    win.removeEventListener("blur", shrinkAll);
    win.removeEventListener("pageshow", onShow);
    win.cancelAnimationFrame(frame);
    win.clearTimeout(later);
  };
}
