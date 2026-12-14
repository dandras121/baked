import type { ReactNode } from "react";
import type { EnquiryState } from "@/app/(site)/bespoke/actions";
import type { BlobMode } from "@/lib/storage";
import contact from "@/components/contact/contact.module.css";
import { formatPrice } from "@/lib/money";
import type { Settings } from "@/lib/settings";
import { numberInWords } from "@/lib/words";
import { BespokeForm } from "./bespoke-form";
import styles from "./bespoke.module.css";

const STEPS = [
  ["You send this form", "However rough the idea is."],
  ["I reply within 24 hours", "By e-mail or phone, and we talk it through."],
  ["You decide", "Nothing is paid until you agree."],
] as const;

/**
 * Bespoke enquiry (§7.1; desktop 660:4068, tablet 1559:11694, phone 847:8028). Redesigned 2026-12-11 (Bohoka): one
 * centred column almost edge to edge instead of two halves — “Dreams come true.”, the intro, How this works with
 * Ideally, ask this far ahead in one soft panel, then each question in its own white card. Figures from Settings.
 */
export function BespokePage({
  settings,
  today,
  inspired,
  direct,
  action,
}: {
  settings: Settings | null;
  today: string;
  /** The “Inspired by” card, when the page came from the gallery (streams in on its own). */
  inspired?: ReactNode;
  direct: BlobMode;
  action: (s: EnquiryState, f: FormData) => Promise<EnquiryState>;
}) {
  const minimum = settings?.bespokeMinimumPence ?? 16000;
  const weeks = settings?.bespokeLeadTimeWeeks ?? 3;
  return (
    <div className={`${contact.page} ${styles.page}`}>
      <h1 className={`${contact.title} ${styles.title}`}>
        Dreams <br />
        come true.
      </h1>
      <div className={styles.body}>
        <p className={`${contact.intro} ${styles.intro}`}>
          Most of this is tap-and-go. Only the description and your contact
          details need typing. Bespoke cakes start at {formatPrice(minimum)}.
        </p>
        <aside className={styles.aside} aria-labelledby="how-this-works">
          <section className={styles.how}>
            <h2 id="how-this-works" className={styles.panelTitle}>
              How this works
            </h2>
            <ol className={styles.steps}>
              {STEPS.map(([title, text], i) => (
                <li key={title}>
                  <span className={styles.disc} aria-hidden>
                    {i + 1}
                  </span>
                  <span>
                    <span className={styles.stepTitle}>{title}</span>
                    <span className={styles.stepText}>{text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <section className={styles.aheadBox}>
            <h2 className={styles.panelTitle}>Ideally, ask this far ahead</h2>
            <dl className={styles.ahead}>
              <div>
                <dt>Celebration cakes</dt>
                <dd>
                  {numberInWords(weeks)} to {numberInWords(weeks + 1)} weeks
                </dd>
              </div>
              <div>
                <dt>Wedding cakes</dt>
                <dd>six months or more</dd>
              </div>
            </dl>
            {/* A guide, not a deadline (Bohoka 2026-11-09). */}
            <p className={styles.later}>
              Later is often fine too — send it anyway and I will tell you
              within 24 hours whether I can fit it in.
            </p>
          </section>
        </aside>
        <BespokeForm
          minimumPence={minimum}
          leadWeeks={weeks}
          deliveryArea={settings?.deliveryArea ?? "Edinburgh & the Lothians"}
          today={today}
          inspired={inspired}
          direct={direct}
          action={action}
        />
      </div>
    </div>
  );
}
