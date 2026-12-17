import type React from "react";

/** The flow's slider pill, 58 CSS px wide (when-popups and where-step CSS). */
const THUMB = 58;

/** The value under a point of a range input, as the browser lays its pill (centred from half a pill in at each end). */
export function valueAt(
  left: number,
  width: number,
  x: number,
  min: number,
  max: number,
  step: number,
) {
  const f = (x - left - THUMB / 2) / Math.max(1, width - THUMB);
  const v = min + Math.min(1, Math.max(0, f)) * (max - min);
  return Math.min(
    max,
    Math.max(min, Math.round((v - min) / step) * step + min),
  );
}

/**
 * The flow's sliders are easy to drag (Bohoka 2026-12-17): touch them anywhere along the track, not only on the pill,
 * and the pill jumps there and follows the finger or the mouse till it is let go (pointer capture; the page does not
 * scroll meanwhile: touch-action none in the CSS). The arrow keys still work as on any slider; only then does the pill
 * show that it has the focus (`data-keys`), so a tap leaves no ring.
 */
export function sliderDrag(
  min: number,
  max: number,
  step: number,
  set: (value: number) => void,
) {
  const at = (el: HTMLInputElement, x: number) => {
    const r = el.getBoundingClientRect();
    return valueAt(r.left, r.width, x, min, max, step);
  };
  return {
    onPointerDown(e: React.PointerEvent<HTMLInputElement>) {
      if (e.button !== 0) return;
      const el = e.currentTarget;
      e.preventDefault();
      el.focus({ preventScroll: true });
      delete el.dataset.keys;
      el.setPointerCapture?.(e.pointerId);
      set(at(el, e.clientX));
    },
    onPointerMove(e: React.PointerEvent<HTMLInputElement>) {
      const el = e.currentTarget;
      if (el.hasPointerCapture?.(e.pointerId)) set(at(el, e.clientX));
    },
    onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
      e.currentTarget.dataset.keys = "";
    },
  };
}
