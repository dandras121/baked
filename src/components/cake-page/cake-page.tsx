"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { unstable_rethrow } from "next/navigation";
import {
  addToOrder,
  loadLine,
  type AddState,
} from "@/app/(site)/cakes/[slug]/actions";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Overlay } from "@/components/ui/overlay";
import { Link } from "@/components/ui/link";
import {
  allergenLine,
  includesLine,
  linePricePence,
  NO_ANSWERS,
  priceDetail,
  sizeChoices,
  tierWords,
  type Answers,
} from "@/lib/cake-config";
import type { CakePageData } from "@/lib/cake-page";
import type { Allergen } from "@/lib/constants";
import { formatPrice } from "@/lib/money";
import { ORDER_CHANGED } from "@/lib/my-order";
import { inscriptionError, LINE_COPY, optionErrors } from "@/lib/order-line";
import { AddedPanel, CapPanel, InscriptionBlock } from "./cake-order";
import { CakeMedia } from "./cake-media";
import styles from "./cake-page.module.css";
import { OptionBlock, Pill } from "./option-block";
import { PriceFigure } from "./price-figure";
import { revealProblem } from "@/motion/reveal-problem";
import { isMotionReduced } from "@/motion/reduced-motion";
import { LinkArrow } from "@/components/ui/link-arrow";

const ERROR_ORDER = (cake: CakePageData) => [
  ...cake.options.map((o) => `option-${o.id}`),
  "inscription",
];

/**
 * The cake page, step 1 — The cake (§5.1; desktop 609:2889, phone 815:5841; with options 1715:11996). The size
 * (the smallest pre-selected), Linda's options (§5.8), the inscription and its preview, the live price (ANIM-20),
 * the allergen line (it follows the options) and Add to your order: the cap first, then every option and the
 * inscription, then “Leave the cake plain?”, then “Added to your order” (or the cap notice). Without JavaScript the
 * same form posts to the server, which asks the same questions. No checkout stepper here (Bohoka 2026-12-16: the picture fits the screen instead); it starts at step 2.
 */
/** How long the button's tick shows before the form starts to leave (its pop takes 500 ms). */
const TICK_MS = 560;

export function CakePage({
  cake,
  kitchen,
}: {
  cake: CakePageData;
  kitchen: readonly Allergen[];
}) {
  const sizes = sizeChoices(cake.sizes);
  const INITIAL: AddState = {
    kind: "idle",
    errors: {},
    notice: null,
    lines: [],
    values: {
      size: sizes[0]?.id ?? null,
      answers: NO_ANSWERS,
      inscription: "",
    },
  };
  // Without JavaScript the form posts here; with it, the wrapper turns a lost connection into a notice.
  const [posted, postAction] = useActionState(addToOrder, INITIAL);
  const [state, formAction, pending] = useActionState<AddState, FormData>(
    async (previous, form) => {
      try {
        return await addToOrder(previous, form);
      } catch (error) {
        unstable_rethrow(error); // Save this cake goes back to the step it came from
        return {
          ...previous,
          kind: "failed",
          errors: {},
          notice: LINE_COPY.failed,
        };
      }
    },
    posted,
  );
  const [sizeId, setSizeId] = useState(posted.values.size ?? sizes[0]?.id);
  const [answers, setAnswers] = useState<Answers>(posted.values.answers);
  const [inscription, setInscription] = useState(posted.values.inscription);
  const [errors, setErrors] = useState<Record<string, string>>(posted.errors);
  const [askPlain, setAskPlain] = useState(false);
  const [seen, setSeen] = useState(state);
  const [focusFirst, setFocusFirst] = useState(0);
  // Add was pressed here (not a JavaScript-free post): its answer may play the way out of the form.
  const [armed, setArmed] = useState(false);
  // The answer whose arrival is still playing the form's way out (Bohoka 2026-12-16): until it ends, the form stays.
  const [leaving, setLeaving] = useState<AddState | null>(null);
  const swapRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const plainRef = useRef<HTMLInputElement>(null);
  // Where the focus goes when the sheet closes: the field (Add a message, Esc) or the added panel (Yes).
  const afterSheet = useRef<"field" | "added">("field");
  // Edit mode (§5.1): /cakes/{slug}?line={id}&from={step} loads that line; the button saves it in place.
  const [editing, setEditing] = useState<{ line: number; from: string } | null>(
    null,
  );
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const line = Number(q.get("line"));
    if (!Number.isInteger(line) || line <= 0) return;
    let live = true;
    void loadLine(cake.slug, line).then((found) => {
      if (!live || !found) return;
      setSizeId(found.size);
      setAnswers(found.answers);
      setInscription(found.inscription);
      setEditing({ line, from: q.get("from") ?? "" });
    });
    return () => {
      live = false;
    };
  }, [cake.slug]);
  const size = sizes.find((s) => s.id === sizeId) ?? sizes[0];
  const price = size ? linePricePence(size, cake.options, answers) : 0;
  const includes = includesLine(cake.options, answers);

  // A server answer: errors come back under their fields; “plain” opens the sheet.
  if (state !== seen) {
    setSeen(state);
    if (state.kind === "invalid") {
      setErrors(state.errors);
      setFocusFirst((n) => n + 1);
    }
    if (state.kind === "plain") setAskPlain(true);
    if (state.kind === "added" || state.kind === "cap") {
      if (armed && !isMotionReduced()) setLeaving(state);
      setArmed(false);
    }
  }

  useEffect(() => {
    if (!focusFirst) return;
    const first = ERROR_ORDER(cake).find((f) => errors[f]);
    // The page glides to it, then the focus goes in (Bohoka 2026-12-16, src/motion/reveal-problem.ts).
    revealProblem(
      formRef.current?.querySelector<HTMLElement>(
        `[data-field="${first}"] input:not([type=hidden]), [data-field="${first}"] textarea`,
      ),
    );
    // Only when a failed Add asks for it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusFirst]);

  /** A field with an error is checked again as it is corrected. */
  const recheck = (nextAnswers: Answers, nextInscription: string) => {
    if (!Object.keys(errors).length) return;
    const now: Record<string, string> = {};
    for (const [id, m] of Object.entries(
      optionErrors(cake.options, nextAnswers),
    ))
      if (errors[`option-${id}`]) now[`option-${id}`] = m;
    const ins = cake.offerInscription
      ? inscriptionError(nextInscription)
      : null;
    if (ins && errors.inscription) now.inscription = ins;
    setErrors(now);
  };

  // Where “Add to your order” is on screen when it is pressed: the answer's first button comes to that very place,
  // so the page does not move when the form gives way to “Added to your order” (Bohoka 2026-12-16: „ne ugorjon az
  // oldal sehova … smooth”).
  const addAt = useRef<number | null>(null);
  const submit = (plain: boolean) => {
    const form = formRef.current;
    if (!form || pending) return;
    addAt.current =
      form.querySelector(`.${styles.add}`)?.getBoundingClientRect().top ?? null;
    if (plainRef.current) plainRef.current.value = plain ? "1" : "";
    setArmed(true);
    const data = new FormData(form);
    startTransition(() => formAction(data));
  };

  const done = state.kind === "added" || state.kind === "cap";
  // The form's way out is playing: the form is still there and the answer is not yet.
  const outgoing = done && leaving === state;
  const answerShown = done && !outgoing;

  // 1 · The way out (Bohoka 2026-12-16): first “Adding” turns into a tick on the button („átváltozzon … egy
  // pipává”, Button `done`); then every block of the form, the lowest first, grows a touch and fades („alulról
  // fölfele … egy picit megnő, aztán így eltűnik”). Then the stretch keeps the form's height and the answer takes
  // its place inside it.
  useLayoutEffect(() => {
    if (!outgoing) return;
    const form = formRef.current;
    const swap = swapRef.current;
    if (!form || !swap) return;
    // The browser's own scroll anchoring would answer the height changes with jumps of its own: off until the end.
    document.documentElement.style.overflowAnchor = "none";
    const blocks = [...form.children]
      .filter((el): el is HTMLElement => el instanceof HTMLElement)
      .filter((el) => el.getClientRects().length > 0)
      .reverse();
    const step =
      blocks.length > 1 ? Math.min(35, 160 / (blocks.length - 1)) : 0;
    const out = blocks.map((el, i) =>
      el.animate(
        [
          { opacity: 1, transform: "none" },
          { opacity: 1, transform: "scale(1.025)", offset: 0.35 },
          { opacity: 0, transform: "scale(0.97) translateY(-6px)" },
        ],
        {
          duration: 280,
          // The tick has its moment first (TICK_MS).
          delay: TICK_MS + i * step,
          easing: "cubic-bezier(0.3, 0, 0.2, 1)",
          fill: "forwards",
        },
      ),
    );
    let live = true;
    let handed = false;
    void Promise.all(out.map((a) => a.finished))
      .then(() => {
        if (!live) return;
        swap.style.height = `${swap.offsetHeight}px`;
        swap.style.overflow = "clip";
        handed = true;
        setLeaving(null);
      })
      .catch(() => {});
    return () => {
      live = false;
      // Stopped before the answer took over (the page left): scroll anchoring comes back now.
      if (!handed)
        document.documentElement.style.removeProperty("overflow-anchor");
      for (const a of out) a.cancel();
    };
  }, [outgoing]);

  // 2 · The answer arrives. Where “Add to your order” was pressed, the answer's first button comes, so the page does
  // not jump (Bohoka 2026-12-16). After the way out, the stretch closes from the form's height to the answer's while the
  // page glides by the same measure; then the card pops up and the mascot peeks in. Reduced motion: all at once.
  useLayoutEffect(() => {
    const at = addAt.current;
    if (!answerShown || at === null) return;
    addAt.current = null;
    const swap = swapRef.current;
    const panel = document.querySelector<HTMLElement>(
      'section[aria-labelledby="added-heading"], section[aria-labelledby="cap-heading"]',
    );
    if (!swap || !panel) return;
    const first = panel.querySelector<HTMLElement>("a[href], button") ?? panel;
    const shift = first.getBoundingClientRect().top - at;
    // Read before the stretch is let go to be measured: on a short page the browser would cut the scroll meanwhile.
    const startY = window.scrollY;
    const from = parseFloat(swap.style.height);
    swap.style.height = "";
    swap.style.overflow = "";
    const reduced = isMotionReduced();
    const anchorBack = () =>
      document.documentElement.style.removeProperty("overflow-anchor");
    if (reduced || !from) {
      anchorBack();
      // Before the first paint of the answer: the swap is never seen as a jump.
      if (Math.abs(shift) > 0.5)
        window.scrollTo({ top: window.scrollY + shift, behavior: "instant" });
      if (!reduced)
        panel.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 320,
          easing: "cubic-bezier(0.2, 0, 0, 1)",
        });
      return;
    }
    const to = swap.offsetHeight;
    swap.style.height = `${from}px`;
    swap.style.overflow = "clip";
    if (window.scrollY !== startY)
      window.scrollTo({ top: startY, behavior: "instant" });
    panel.style.opacity = "0";
    const peek = panel.querySelector<HTMLElement>("[data-peek]");
    if (peek) peek.style.opacity = "0";
    const CLOSE = 340;
    const ease = (t: number) => 1 - Math.pow(1 - t, 3);
    let frame = 0;
    let begun: number | null = null;
    const pop = () => {
      swap.style.height = "";
      swap.style.overflow = "";
      anchorBack();
      panel.style.opacity = "";
      panel.animate(
        [
          { opacity: 0, transform: "translateY(10px) scale(0.96)" },
          { opacity: 1, transform: "scale(1.015)", offset: 0.6 },
          { opacity: 1, transform: "none" },
        ],
        { duration: 420, easing: "cubic-bezier(0.2, 0, 0, 1)" },
      );
      if (!peek) return;
      peek.style.opacity = "";
      // Head-down from the corner (Bohoka 2026-12-16: „nézzen be … animációval”): from wholly out of sight it slides
      // in along its own line, then bobs back out a little and in again, as if peeking. It never goes further in than
      // its resting place, so its plate never shows.
      const d = peek.offsetWidth * 1.2;
      const out = (k: number) =>
        `${(0.5 * d * k).toFixed(1)}px ${(-0.866 * d * k).toFixed(1)}px`;
      peek.animate(
        [
          { translate: out(1), easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" },
          {
            translate: "0px 0px",
            offset: 0.55,
            easing: "cubic-bezier(0.4, 0, 0.6, 1)",
          },
          {
            translate: out(0.05),
            offset: 0.78,
            easing: "cubic-bezier(0.4, 0, 0.6, 1)",
          },
          { translate: "0px 0px" },
        ],
        { duration: 680, delay: 120, fill: "backwards" },
      );
    };
    const tick = (now: number) => {
      begun ??= now;
      const t = Math.min(1, (now - begun) / CLOSE);
      const e = ease(t);
      swap.style.height = `${from + (to - from) * e}px`;
      window.scrollTo({ top: startY + shift * e, behavior: "instant" });
      if (t < 1) frame = requestAnimationFrame(tick);
      else pop();
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      anchorBack();
      swap.style.height = "";
      swap.style.overflow = "";
      panel.style.opacity = "";
      if (peek) peek.style.opacity = "";
    };
  }, [answerShown, state]);
  // The “My order” button reads the order again once a cake was added (slice 4.2c).
  useEffect(() => {
    if (state.kind === "added")
      window.dispatchEvent(
        new CustomEvent(ORDER_CHANGED, { detail: state.lines }),
      );
  }, [state]);

  return (
    <>
      <div className={styles.page}>
        <CakeMedia items={cake.media} name={cake.name} />
        <div className={styles.content}>
          <Link href="/cakes" className={styles.back}>
            <LinkArrow back />
            Back to the range
          </Link>
          <h1 className={styles.name}>{cake.name}</h1>
          <p className={styles.whatItIs}>{cake.whatItIs}</p>
          {cake.from && <p className={styles.from}>{cake.from}</p>}

          <div ref={swapRef}>
            {answerShown && state.kind === "added" && (
              <AddedPanel
                lines={state.lines}
                lineId={state.lineId}
                cleared={state.cleared}
              />
            )}
            {answerShown && state.kind === "cap" && <CapPanel />}

            <form
              ref={formRef}
              action={postAction}
              noValidate
              hidden={answerShown}
              onSubmit={(e) => {
                e.preventDefault();
                if (outgoing) return; // already added: the form is on its way out
                const found: Record<string, string> = {};
                for (const [id, m] of Object.entries(
                  optionErrors(cake.options, answers),
                ))
                  found[`option-${id}`] = m;
                const ins = cake.offerInscription
                  ? inscriptionError(inscription)
                  : null;
                if (ins) found.inscription = ins;
                setErrors(found);
                // The cap is the server's to check first; with errors here it still asks, so the cap notice wins.
                if (Object.keys(found).length) setFocusFirst((n) => n + 1);
                submit(false);
              }}
            >
              <input type="hidden" name="slug" value={cake.slug} />
              {editing && (
                <>
                  <input type="hidden" name="line" value={editing.line} />
                  <input type="hidden" name="from" value={editing.from} />
                </>
              )}
              <input
                ref={plainRef}
                type="hidden"
                name="plain"
                defaultValue=""
              />
              {size && (
                <fieldset className={styles.section}>
                  <legend className={styles.sectionLabel}>Size</legend>
                  {sizes.length === 1 ? (
                    <>
                      <input type="hidden" name="size" value={size.id} />
                      <p className={styles.oneSize}>
                        Serves {size.serves} · {tierWords(size.tiers)}
                      </p>
                    </>
                  ) : (
                    <div className={styles.pills} data-kind="size">
                      {sizes.map((s) => (
                        <Pill
                          key={s.id}
                          name="size"
                          value={s.id}
                          checked={s.id === size.id}
                          title={s.name}
                          extra={s.extra}
                          detail={tierWords(s.tiers)}
                          onChange={() => setSizeId(s.id)}
                        />
                      ))}
                    </div>
                  )}
                </fieldset>
              )}

              {cake.options.map((o) => (
                <OptionBlock
                  key={o.id}
                  option={o}
                  answers={answers}
                  error={errors[`option-${o.id}`]}
                  onChange={(a) => {
                    setAnswers(a);
                    recheck(a, inscription);
                  }}
                />
              ))}

              {cake.offerInscription && (
                <InscriptionBlock
                  value={inscription}
                  error={errors.inscription}
                  onChange={(t) => {
                    setInscription(t);
                    recheck(answers, t);
                  }}
                />
              )}

              <div className={styles.price}>
                <PriceFigure
                  text={formatPrice(price)}
                  className={styles.amount}
                />
                {size && (
                  <p className={styles.detail}>
                    {priceDetail(size, {
                      offered: cake.offerInscription,
                      text: inscription,
                    })}
                  </p>
                )}
              </div>
              {includes && <p className={styles.includes}>{includes}</p>}

              {/* Without JavaScript the plain question comes back from the server as part of the page (only a
              JavaScript-free post fills `posted`; with JavaScript the sheet asks instead). */}
              {posted.kind === "plain" && (
                <Notice title={LINE_COPY.plainTitle}>
                  {LINE_COPY.plainText}{" "}
                  <button
                    type="submit"
                    name="plain"
                    value="1"
                    className={styles.noJsButton}
                  >
                    Yes, keep it plain
                  </button>
                </Notice>
              )}

              <Button
                type="submit"
                block
                className={styles.add}
                busy={pending}
                busyLabel={editing ? "Saving" : "Adding"}
                done={outgoing}
                doneLabel={
                  state.kind === "cap"
                    ? "Not added"
                    : editing
                      ? "Saved"
                      : "Added"
                }
                doneMark={state.kind === "cap" ? "cross" : "tick"}
              >
                {editing ? "Save this cake" : "Add to your order"}
              </Button>
              {state.kind === "failed" && state.notice && (
                <div className={styles.addNotice}>
                  <Notice
                    tone="error"
                    urgent
                    title={editing ? "Nothing was saved" : "Nothing was added"}
                  >
                    {state.notice}
                  </Notice>
                </div>
              )}
              {!editing && (
                <p className={styles.addNote}>
                  Nothing is charged yet — add another cake if you need one,
                  then pick a date for the whole order.
                </p>
              )}
            </form>
          </div>
        </div>

        <section
          className={styles.allergens}
          aria-labelledby="allergens-heading"
        >
          <h2 id="allergens-heading" className={styles.sectionLabel}>
            Allergens
          </h2>
          <p className={styles.allergenLine} aria-live="polite">
            {allergenLine(cake.allergens, cake.options, answers, kitchen)}
          </p>
          <Link href="/allergens" className={styles.allergenLink}>
            See full allergen information
            <LinkArrow />
          </Link>
        </section>

        <Overlay
          open={askPlain}
          title={LINE_COPY.plainTitle}
          description={LINE_COPY.plainText}
          onClose={() => {
            // Esc = Add a message: back to the field.
            afterSheet.current = "field";
            setAskPlain(false);
          }}
          returnFocus={() =>
            afterSheet.current === "added"
              ? document.getElementById("added-heading")
              : (formRef.current?.querySelector<HTMLInputElement>(
                  '[name="inscription"]',
                ) ?? null)
          }
        >
          {/* The usual button size, at every width (Bohoka 2026-12-11; drawn 32 / 34 high, 974:9142, 975:9173). */}
          <Button
            onClick={() => {
              afterSheet.current = "added";
              setAskPlain(false);
              submit(true);
            }}
          >
            Yes, keep it plain
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              afterSheet.current = "field";
              setAskPlain(false);
            }}
          >
            Add a message
          </Button>
        </Overlay>
      </div>
    </>
  );
}
