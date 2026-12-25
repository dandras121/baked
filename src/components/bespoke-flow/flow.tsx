"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isMotionReduced } from "@/motion/reduced-motion";
import {
  COVERED_AT,
  popIn,
  SLIDE_MS,
  slideKeyframes,
  sendOut,
  whenPressed,
} from "./flow-motion";
import { Intro } from "./intro";
import { OccasionStep } from "./occasion";
import { Stepper } from "./stepper";
import { WhenStep } from "./when-step";
import { type Idea, IdeaStep } from "./idea-step";
import { ideaAnswer } from "./idea-answer";
import { TasteStep } from "./taste-step";
import { WhereStep, type WhereSettings } from "./where-step";
import { type Where, whereAnswer } from "./where-answers";
import { AboutStep } from "./about-step";
import { SummaryStep } from "./summary-step";
import type { Details } from "./summary";
import { type About, aboutAnswer } from "./about-answers";
import { type Taste, tasteAnswer } from "./taste-answers";
import type { BlobMode } from "@/lib/storage";
import type { FlowSent, sendFlowEnquiry } from "@/app/(site)/bespoke/actions";
import { EnquirySummary } from "@/components/bespoke/enquiry-pages";
import { DoneStep } from "./done-step";
import { LinkArrow } from "@/components/ui/link-arrow";
import { clearSaved, type Drafts, loadSaved, save } from "./saved";
import {
  DONE,
  type FlowStep,
  INTRO,
  OCCASIONS,
  type OccasionId,
  STEP_NAMES,
} from "./steps";
import { whenAnswer } from "./when-answers";
import { PHONE_QUERY } from "./frame";
import styles from "./flow.module.css";

/**
 * On the phone, scrolled down: the page glides up to its top (an ease-in-out, 300–650 ms by the way to go), then
 * `then` runs; at the top already, or elsewhere, at once. A touch on the screen stops the glide where it is and goes
 * on. Returns a stop.
 */
function glideToTop(then: () => void): () => void {
  const from = window.scrollY;
  if (from < 2 || !matchMedia(PHONE_QUERY).matches) {
    then();
    return () => {};
  }
  const ms = Math.min(650, 300 + from * 0.35);
  const t0 = performance.now();
  let frame = 0;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    window.removeEventListener("touchstart", finish);
    then();
  };
  const tick = (t: number) => {
    const k = Math.min((t - t0) / ms, 1);
    const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
    window.scrollTo({ top: from * (1 - e), behavior: "instant" });
    if (k < 1) frame = requestAnimationFrame(tick);
    else finish();
  };
  window.addEventListener("touchstart", finish, { passive: true });
  frame = requestAnimationFrame(tick);
  return () => {
    done = true;
    cancelAnimationFrame(frame);
    window.removeEventListener("touchstart", finish);
  };
}

type View = "intro" | "steps" | "recap";

/** Step 7, “Your cake”: the summary. */
const SUMMARY = STEP_NAMES.length;
/** After Done: what was sent, as a page (Done's “Summary”, slice B9b). */
const RECAP = DONE + 1;

/**
 * The new bespoke enquiry, desktop (Bohoka 2026-12-16). One page: “Let's get started”, then the steps under the
 * indicator. “Start enquiry” slides the steps in from the right over the intro, as a page opens; from there on a
 * step changes in place, all of a piece (StepsView). Built at /bespoke/new till it can send (slice B8).
 */
export function BespokeFlow({
  leadWeeks,
  kitchen,
  where,
  direct,
  send,
}: {
  leadWeeks: number;
  /** Settings → the kitchen also handles, as words (step 4's avoid popup). */
  kitchen: string[];
  /** Settings for step 5's lines: the town, the delivery area and districts, the charge, the bespoke minimum. */
  where: WhereSettings;
  /** Pictures upload straight to the Blob store (and how), or through the site. */
  direct: BlobMode;
  /** Send it to Linda (the server action, slice B8b). */
  send: typeof sendFlowEnquiry;
}) {
  // The flow is on screen (by-width.module.css: no footer, a white ground). A flag, not `body:has(.flow)`: the
  // router keeps a page left behind in the document, hidden (cacheComponents), and the footer went from every page
  // visited after this one (Bohoka 2026-12-25). Hidden, the flow's effects are cleaned up, so the flag goes with it.
  useLayoutEffect(() => {
    const d = document.documentElement.dataset;
    d.flowReady = "";
    d.flow = "";
    return () => {
      delete d.flow;
    };
  }, []);
  const [step, setStep] = useState<FlowStep>(INTRO);
  const [answers, setAnswers] = useState<(string | null)[]>([]);
  /** The answers themselves, so a step opens with them again and the summary reads them (slice B8a). */
  const [details, setDetails] = useState<Details>({});
  /** Changing one answer from the summary: its step goes straight back there (Proposal 11.B8a). */
  const [editing, setEditing] = useState(false);
  const view: View =
    step === INTRO ? "intro" : step === RECAP ? "recap" : "steps";
  /** What was sent (slice B9b): Done and its Summary read it. */
  const [sent, setSent] = useState<FlowSent | null>(null);
  /** The view being covered by the one sliding in. */
  const [old, setOld] = useState<View | null>(null);
  const now = useRef<HTMLDivElement>(null);
  const behind = useRef<HTMLDivElement>(null);
  /** The view whose heading last took the focus (the page's first showing keeps the focus where it is). */
  const focused = useRef<View>("intro");
  /** The enquiry's key (made on first use): the server binds each uploaded picture to it, and the send (B8). */
  const formKey = useRef("");
  const keyOf = () => (formKey.current ||= crypto.randomUUID());
  /** What each step holds before it is answered (kept over a refresh with the rest). */
  const [drafts, setDrafts] = useState<Drafts>({});
  const draft = (d: Drafts) => setDrafts((x) => ({ ...x, ...d }));

  // A refresh lands where it was, with everything typed (saved.ts). The page is prerendered with “Let's get
  // started”; the kept enquiry takes its place before the first frame the script draws.
  const restored = useRef(false);
  useLayoutEffect(() => {
    const s = loadSaved();
    if (!s || s.step >= DONE) return;
    formKey.current = s.formKey;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the kept enquiry is known only in the browser
    setAnswers(s.answers);
    setDetails(s.details);
    setDrafts(s.drafts);
    setEditing(s.editing);
    setStep(s.step);
  }, []);
  useEffect(() => {
    // (the first run sees the page's first, empty state: the kept one is being restored)
    if (!restored.current) {
      restored.current = true;
      return;
    }
    if (step >= DONE) return clearSaved();
    save({
      v: 1,
      step,
      answers,
      details,
      drafts,
      formKey: formKey.current,
      editing,
    });
  }, [step, answers, details, drafts, editing]);

  const start = () => {
    setOld(isMotionReduced() ? null : "intro");
    setStep(1);
  };
  /** Done's Summary opens as a page does (the steps' slide), and back. */
  const recap = (open: boolean) => {
    setOld(isMotionReduced() ? null : view);
    setStep(open ? RECAP : DONE);
  };

  useLayoutEffect(() => {
    const el = now.current;
    if (!el) return;
    // The steps' first heading takes the focus (it is read out), without scrolling.
    if (focused.current !== view) {
      focused.current = view;
      el.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
    }
    if (old === null) return;
    window.scrollTo({ top: 0, behavior: "instant" });
    const slide = el.animate(slideKeyframes(el.offsetWidth), {
      duration: SLIDE_MS,
    });
    const gone = behind.current?.animate(
      [{ opacity: 1 }, { opacity: 1, offset: COVERED_AT }, { opacity: 0 }],
      { duration: SLIDE_MS, easing: "steps(1, end)", fill: "forwards" },
    );
    let over = false;
    slide.finished.then(
      () => {
        if (over) return;
        over = true;
        setOld(null);
      },
      () => {},
    );
    return () => {
      over = true;
      slide.cancel();
      gone?.cancel();
    };
  }, [view, old]);

  const answer = (n: number, text: string, kept: Details) => {
    setAnswers((a) => {
      const next = [...a];
      next[n - 1] = text;
      return next;
    });
    setDetails((d) => ({ ...d, ...kept }));
    // its draft is the answer now
    setDrafts((x) => {
      const rest = { ...x };
      for (const k of Object.keys(kept)) delete rest[k as keyof Drafts];
      return rest;
    });
    setEditing(false);
    setStep(editing ? SUMMARY : n + 1);
  };

  // Each view keeps its key, so the intro going behind stays as it is (its pictures do not pop again).
  const shown: View[] = old === null ? [view] : [old, view];
  return (
    <div className={styles.flow} data-step={step}>
      {shown.map((v) => (
        <div
          key={v}
          ref={v === view ? now : behind}
          className={v === view ? styles.now : styles.behind}
          inert={v !== view}
          aria-hidden={v !== view || undefined}
        >
          {v === "intro" ? (
            <Intro onStart={start} />
          ) : v === "recap" ? (
            sent && (
              <div className={styles.recap}>
                <EnquirySummary
                  reference={sent.reference}
                  rows={sent.rows}
                  phone={sent.phone}
                />
              </div>
            )
          ) : (
            <StepsView
              step={step}
              answers={answers}
              leadWeeks={leadWeeks}
              details={details}
              drafts={drafts}
              onDraft={draft}
              onOccasion={(id) => {
                answer(1, OCCASIONS.find((o) => o.id === id)!.answer, {
                  occasion: id,
                });
              }}
              onWhen={(w) => answer(2, whenAnswer(w), { when: w })}
              formKey={keyOf}
              direct={direct}
              onIdea={(idea) =>
                answer(3, ideaAnswer(idea.text, idea.pictures.length), {
                  idea,
                })
              }
              kitchen={kitchen}
              onTaste={(t) => answer(4, tasteAnswer(t), { taste: t })}
              where={where}
              onWhere={(w) => answer(5, whereAnswer(w), { where: w })}
              onAbout={(a) => answer(6, aboutAnswer(a), { about: a })}
              onSummary={() => recap(true)}
              onSend={async (honeypot) => {
                const r = await send({
                  details,
                  formKey: keyOf(),
                  pictures: details.idea?.pictures.map((p) => p.id) ?? [],
                  // Came from a gallery photo (“Inspired by”, §7.1): the page's ?inspired=, kept with the enquiry.
                  inspired:
                    Number(
                      new URLSearchParams(window.location.search).get(
                        "inspired",
                      ),
                    ) || null,
                  honeypot,
                });
                if ("notice" in r) return r;
                setSent(r.sent);
                setStep(DONE);
              }}
              onEdit={(n) => {
                setEditing(true);
                setStep(n);
              }}
              onBack={() => {
                setEditing(false);
                // From the first step back to “Let's get started”, as it was.
                if (step === 1) {
                  setOld(null);
                  setStep(INTRO);
                } else setStep(step - 1);
              }}
            />
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * The steps under the indicator. A step changes all of a piece, with no page opening (Bohoka 2026-12-16: „mintha
 * egyben töltött volna be”): the answer is written into the indicator and it steps on (Stepper), the pressed card
 * plays its press to the end, the step's parts leave to the left one after another, then the next step's parts pop
 * up one after another; its heading takes the focus.
 */
function StepsView({
  step,
  answers,
  details,
  leadWeeks,
  onOccasion,
  onWhen,
  formKey,
  direct,
  onIdea,
  kitchen,
  onTaste,
  where,
  onWhere,
  onAbout,
  onEdit,
  onSend,
  onSummary,
  onBack,
  drafts,
  onDraft,
}: {
  step: FlowStep;
  answers: (string | null)[];
  details: Details;
  leadWeeks: number;
  onOccasion: (id: OccasionId) => void;
  onWhen: (w: { people: number; date: string }) => void;
  formKey: () => string;
  direct: BlobMode;
  onIdea: (idea: Idea) => void;
  kitchen: string[];
  onTaste: (taste: Taste) => void;
  where: WhereSettings;
  onWhere: (w: Where) => void;
  onAbout: (a: About) => void;
  onEdit: (step: number) => void;
  onSend: (honeypot: string) => Promise<{ notice: string } | undefined>;
  onSummary: () => void;
  /** “Back one step”: the step before (from the first, “Let's get started”). */
  onBack: () => void;
  drafts: Drafts;
  onDraft: (d: Drafts) => void;
}) {
  /** The step whose parts are on screen (behind `step` while they leave). */
  const [body, setBody] = useState(step);
  const box = useRef<HTMLDivElement>(null);
  const pressed = useRef<HTMLElement | null>(null);
  const arrived = useRef(false);

  useLayoutEffect(() => {
    if (body === step) return;
    const el = box.current;
    if (!el || isMotionReduced()) {
      setBody(step);
      return;
    }
    let stop = () => {};
    let over = false;
    void whenPressed(pressed.current).then(() => {
      if (over) return;
      // On the phone the page first glides up to its top, then the step changes there (Bohoka 2026-12-17).
      stop = glideToTop(() => {
        if (over) return;
        stop = sendOut(el, () => {
          if (!over) setBody(step);
        });
      });
    });
    return () => {
      over = true;
      stop();
    };
  }, [step, body]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    // The first step came with the slide; a later one pops up and its heading takes the focus.
    if (!arrived.current) {
      arrived.current = true;
      return;
    }
    // Every step opens at the top of the page, its indicator in sight (Bohoka 2026-12-17: one screen).
    window.scrollTo({ top: 0, behavior: "instant" });
    el.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
    if (!isMotionReduced()) return popIn(el);
  }, [body]);

  return (
    <section className={styles.step} aria-labelledby="bx-step-title">
      <Stepper step={step} answers={answers} />
      {/* Top left on every step till it is sent (Bohoka 2026-12-17: „bal felső sarokban … pici betűs back”); Done
          has its own “Back to home” there. It stays put while the steps change under it. */}
      {step < DONE && (
        <button
          type="button"
          className={`${styles.back} hit-44`}
          data-pressable
          onClick={(e) => {
            pressed.current = e.currentTarget;
            onBack();
          }}
        >
          <LinkArrow back />
          Back one step
        </button>
      )}
      <div ref={box} key={body} data-body={body}>
        {body === 1 ? (
          <OccasionStep
            onChoose={(id, card) => {
              pressed.current = card;
              onOccasion(id);
            }}
          />
        ) : body === 2 ? (
          <WhenStep
            occasion={answers[0] ?? ""}
            leadWeeks={leadWeeks}
            start={drafts.when ?? details.when}
            onDraft={(when) => onDraft({ when })}
            onDone={(w) => {
              pressed.current = document.activeElement as HTMLElement | null;
              onWhen(w);
            }}
          />
        ) : body === 3 ? (
          <IdeaStep
            formKey={formKey}
            direct={direct}
            start={drafts.idea ?? details.idea}
            onDraft={(idea) => onDraft({ idea })}
            onDone={(idea) => {
              pressed.current = document.activeElement as HTMLElement | null;
              onIdea(idea);
            }}
          />
        ) : body === 4 ? (
          <TasteStep
            kitchen={kitchen}
            start={drafts.taste ?? details.taste}
            onDraft={(taste) => onDraft({ taste })}
            onDone={(t) => {
              pressed.current = document.activeElement as HTMLElement | null;
              onTaste(t);
            }}
          />
        ) : body === 5 ? (
          <WhereStep
            settings={where}
            start={drafts.where ?? details.where}
            onDraft={(where) => onDraft({ where })}
            onDone={(w) => {
              pressed.current = document.activeElement as HTMLElement | null;
              onWhere(w);
            }}
          />
        ) : body === 6 ? (
          <AboutStep
            start={drafts.about ?? details.about}
            onDraft={(about) => onDraft({ about })}
            onDone={(a) => {
              pressed.current = document.activeElement as HTMLElement | null;
              onAbout(a);
            }}
          />
        ) : body >= DONE ? (
          <DoneStep onSummary={onSummary} />
        ) : (
          <SummaryStep
            details={details}
            town={where.town}
            onChange={(n, from) => {
              pressed.current = from;
              onEdit(n);
            }}
            onSend={onSend}
          />
        )}
      </div>
    </section>
  );
}
