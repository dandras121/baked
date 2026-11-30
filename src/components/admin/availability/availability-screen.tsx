"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  dayOrdersAction,
  openRangeAction,
  saveCapsAction,
  saveLeadTimesAction,
  setDayClosedAction,
} from "@/app/admin/(shell)/availability/actions";
import { Button } from "@/components/ui/button";
import { Overlay } from "@/components/ui/overlay";
import type { Availability, DayOrder } from "@/db/availability-repo";
import {
  adminDay,
  closedRun,
  closeWithOrdersLine,
  slotsLeftThisWeek,
  type AdminDay,
} from "@/lib/admin/availability";
import { calendarMonths, monthDays, type Month } from "@/lib/capacity";
import { formatLongDate, formatShortDate } from "@/lib/london-time";
import styles from "./availability.module.css";
import { CapacityCard } from "./capacity-card";
import { CloseDialog } from "./close-dialog";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const monthName = (m: Month) => `${MONTHS[m.month - 1]} ${m.year}`;
const WEEKDAYS = [
  ["Mon", "M"],
  ["Tue", "T"],
  ["Wed", "W"],
  ["Thu", "T"],
  ["Fri", "F"],
  ["Sat", "S"],
  ["Sun", "S"],
];
const cakes = (n: number) => `${n} ${n === 1 ? "cake" : "cakes"}`;

/**
 * Availability (§9.11; desktop 942:8513, phone 948:8997), Owner: HOW MANY, HOW SOON, the calendar (this month and 12
 * ahead) with a label in words on every day, the legend. Tapping a day lists its orders and offers Close this day /
 * Open this day, saved at once.
 */
export function AvailabilityScreen({ a }: { a: Availability }) {
  const router = useRouter();
  const months = calendarMonths(a.today);
  const [at, setAt] = useState(0);
  const [open, setOpen] = useState<AdminDay | null>(null);
  const [list, setList] = useState<DayOrder[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<string | null>(null);
  const [closing, setClosing] = useState<"day" | "range" | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);

  const month = months[at];
  const { lead, days } = monthDays(month);
  const left = slotsLeftThisWeek(a);
  const lead1 = a.bespokeLeadTimeWeeks;

  const show = async (d: AdminDay, button: HTMLButtonElement) => {
    opener.current = button;
    setOpen(d);
    setList(null);
    setLine(null);
    const r = await dayOrdersAction(d.date);
    if (r) setList(r);
    else setLine("You are signed out — sign in again.");
  };

  const change = async (job: () => Promise<{ kind: string }>) => {
    if (!open) return;
    setBusy(true);
    const r = await job();
    setBusy(false);
    if (r.kind === "saved") {
      setOpen(null);
      router.refresh();
    } else
      setLine(
        r.kind === "signed-out"
          ? "You are signed out — sign in again. Nothing was changed."
          : r.kind === "past"
            ? "That day has passed — nothing was changed."
            : "Nothing was changed — please try again.",
      );
  };

  const shown = open ? adminDay(open.date, a) : null;
  const said = shown?.name.slice(shown.name.indexOf(": ") + 2) ?? "";
  const note = open ? a.notes[open.date] : undefined;
  const run = open ? closedRun(open.date, a.closed) : null;

  return (
    <>
      <h1 className={styles.title}>Availability</h1>
      <p className={styles.subtitle}>
        {monthName(months[0])} · {left} of {a.weeklyCap}{" "}
        <span className={styles.wide}>slots </span>left this week
      </p>

      <div className={styles.cards}>
        <CapacityCard
          id="how-many"
          title="How many"
          value={`${cakes(a.dailyCap)} a day · ${a.weeklyCap} a week`}
          hint="Above this the calendar closes the day by itself."
          fields={[
            { key: "daily", label: "Cakes a day", value: a.dailyCap },
            { key: "weekly", label: "Cakes a week", value: a.weeklyCap },
          ]}
          save={(d, w) => saveCapsAction(d, w)}
        />
        <CapacityCard
          id="how-soon"
          title="How soon"
          value={`${a.leadTimeDays} days ready-made · ${lead1}–${lead1 + 1} weeks bespoke`}
          hint="Anything sooner shows as too soon, not as booked."
          fields={[
            {
              key: "days",
              label: "Ready-made, in days",
              value: a.leadTimeDays,
            },
            { key: "weeks", label: "Bespoke, in weeks", value: lead1 },
          ]}
          save={(d, w) => saveLeadTimesAction(d, w)}
        />
      </div>

      <div className={styles.columns}>
        <section className={styles.calendar} aria-labelledby="cal-month">
          <div className={styles.monthRow}>
            <h2 id="cal-month" className={styles.month} aria-live="polite">
              {monthName(month)}
            </h2>
            <button
              type="button"
              className={styles.arrow}
              aria-label="Previous month"
              disabled={at === 0}
              onClick={() => setAt((x) => Math.max(0, x - 1))}
            >
              <svg viewBox="0 0 7 12" aria-hidden="true">
                <path d="M6 1 1 6l5 5" />
              </svg>
            </button>
            <button
              type="button"
              className={styles.arrow}
              aria-label="Next month"
              disabled={at === months.length - 1}
              onClick={() => setAt((x) => Math.min(months.length - 1, x + 1))}
            >
              <svg viewBox="0 0 7 12" aria-hidden="true">
                <path d="m1 1 5 5-5 5" />
              </svg>
            </button>
          </div>
          <div className={styles.grid} role="group" aria-labelledby="cal-month">
            {WEEKDAYS.map(([wide, narrow], i) => (
              <span key={i} className={styles.weekday} aria-hidden="true">
                <span className={styles.wide}>{wide}</span>
                <span className={styles.narrow}>{narrow}</span>
              </span>
            ))}
            {Array.from({ length: lead }, (_, i) => (
              <span key={`e${i}`} aria-hidden="true" />
            ))}
            {days.map((date) => {
              const d = adminDay(date, a);
              return (
                <button
                  key={date}
                  type="button"
                  className={styles.day}
                  data-kind={d.kind}
                  data-today={date === a.today ? "" : undefined}
                  aria-label={d.name}
                  onClick={(e) => void show(d, e.currentTarget)}
                >
                  <span className={styles.number}>{Number(date.slice(8))}</span>
                  {d.label && <span className={styles.label}>{d.label}</span>}
                  {d.heldLabel && (
                    <span className={styles.label}>{d.heldLabel}</span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <section className={styles.legend} aria-labelledby="legend-h">
          <h2 id="legend-h" className={styles.eyebrow}>
            What the colours mean
          </h2>
          <dl className={styles.keys}>
            {(
              [
                ["free", "free", "Nothing booked"],
                ["booked", `1 of ${a.dailyCap}`, "One cake booked"],
                [
                  "full",
                  `${a.dailyCap} of ${a.dailyCap}`,
                  "Full — closes itself",
                ],
                ["closed", "closed", "Closed by you"],
                ["too-soon", "too soon", "Inside the lead time"],
                ["held", "+1 held", "Held by a customer at checkout"],
              ] as const
            ).map(([kind, term, meaning]) => (
              <div key={kind} className={styles.key}>
                <span
                  className={styles.swatch}
                  data-kind={kind}
                  aria-hidden="true"
                />
                <dt>{term}</dt>
                <dd>{meaning}</dd>
              </div>
            ))}
          </dl>
          <div className={styles.closeButtons}>
            <Button variant="outline" onClick={() => setClosing("day")}>
              Close a day
            </Button>
            <Button variant="outline" onClick={() => setClosing("range")}>
              Close a range
            </Button>
          </div>
          <p className={styles.hint}>
            Closed days are yours — holiday, family, a wedding you are
            attending. Close a range to block more than one day in a single
            step.
          </p>
        </section>
      </div>

      <Overlay
        open={open !== null}
        onClose={() => setOpen(null)}
        title={open ? formatLongDate(open.date, a.today) : ""}
        description={
          said ? said.charAt(0).toUpperCase() + said.slice(1) + "." : null
        }
        returnFocus={() => opener.current}
        classNames={{ body: styles.dayBody }}
      >
        {note && <p className={styles.hint}>Note: {note}</p>}
        {list === null && !line && (
          <p className={styles.hint} role="status">
            Looking up the orders…
          </p>
        )}
        {list && list.length === 0 && (
          <p className={styles.hint}>No orders on this day.</p>
        )}
        {list && list.length > 0 && (
          <ul className={styles.orders}>
            {list.map((o) => (
              <li key={o.id}>
                <Link
                  href={`/admin/orders/${o.number}`}
                  className={styles.order}
                >
                  {o.number} · {o.name}
                </Link>
                <span className={styles.hint}>
                  {o.cakes.join(", ")} ·{" "}
                  {o.handover === "delivery" ? "Delivery" : "Collection"}
                </span>
              </li>
            ))}
          </ul>
        )}
        {shown && shown.kind !== "past" && (
          <>
            {shown.kind !== "closed" && shown.booked > 0 && (
              <p className={styles.hint}>
                {closeWithOrdersLine(formatShortDate(shown.date), shown.booked)}
              </p>
            )}
            <Button
              variant="outline"
              busy={busy}
              busyLabel="Saving"
              onClick={() =>
                void change(() =>
                  setDayClosedAction(shown.date, shown.kind !== "closed"),
                )
              }
            >
              {shown.kind === "closed" ? "Open this day" : "Close this day"}
            </Button>
            {run && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void change(() => openRangeAction(run.from, run.to))
                }
              >
                {`Open ${formatShortDate(run.from)} – ${formatShortDate(run.to)}`}
              </Button>
            )}
          </>
        )}
        {line && (
          <p className={styles.error} role="alert">
            {line}
          </p>
        )}
        <Button variant="text" onClick={() => setOpen(null)}>
          Done
        </Button>
      </Overlay>
      <CloseDialog
        key={closing ?? "shut"}
        mode={closing}
        onClose={() => setClosing(null)}
        a={a}
      />
    </>
  );
}
