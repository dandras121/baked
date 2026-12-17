/**
 * Sets a sentence smaller (its `--fit`, which the CSS multiplies into its font size) till it is no wider than `max`
 * design pixels; `u` is one design pixel in CSS pixels. Set once per answer, never animated. Fraunces draws smaller
 * type a little wider (its optical size), so the fit is found in a few steps.
 */
export function fitLine(el: HTMLElement | null, max: number, u: number) {
  if (!el) return;
  el.style.removeProperty("--fit");
  let fit = 1;
  for (let i = 0; i < 4 && el.offsetWidth > max * u + 0.5; i++) {
    fit *= (max * u) / el.offsetWidth;
    el.style.setProperty("--fit", fit.toFixed(3));
  }
}
