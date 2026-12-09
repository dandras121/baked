"use client";

import { useEffect, useState } from "react";
import { ALL_IDS, GROUPS, STORAGE_KEY } from "./items";
import styles from "./checklist.module.css";

function load(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const ids: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(ids)
      ? ids.filter((id): id is string => ALL_IDS.includes(id as string))
      : [];
  } catch {
    return [];
  }
}

function save(ids: Set<string>) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...ids]));
  } catch {
    // Private windows may refuse storage: the ticks then last until the page is closed.
  }
}

/** Bohoka's checklist (10.4b): the ticks live in this browser only (localStorage). */
export function Checklist() {
  const [done, setDone] = useState<Set<string>>(() => new Set());
  const [onlyOpen, setOnlyOpen] = useState(false);

  // Read after the first paint, so the server's empty list and the browser's first render match.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDone(new Set(load()));
  }, []);

  const toggle = (id: string) =>
    setDone((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      save(next);
      return next;
    });

  const clear = () => {
    if (!window.confirm("Biztosan törlöd az összes pipát?")) return;
    const next = new Set<string>();
    save(next);
    setDone(next);
  };

  return (
    <>
      <div className={styles.bar}>
        <p className={styles.total} aria-live="polite">
          <strong>
            {done.size} / {ALL_IDS.length}
          </strong>{" "}
          kipipálva
        </p>
        <label className={styles.filter}>
          <input
            type="checkbox"
            checked={onlyOpen}
            onChange={(e) => setOnlyOpen(e.target.checked)}
          />
          Csak a még nem pipáltak
        </label>
      </div>

      {GROUPS.map((g) => {
        const count = g.items.filter((i) => done.has(i.id)).length;
        const items = onlyOpen
          ? g.items.filter((i) => !done.has(i.id))
          : g.items;
        return (
          <section
            key={g.id}
            className={styles.group}
            aria-labelledby={`g-${g.id}`}
          >
            <h2 id={`g-${g.id}`} className={styles.title}>
              {g.title}{" "}
              <span className={styles.count}>
                {count} / {g.items.length}
              </span>
            </h2>
            <p className={styles.how}>{g.how}</p>
            <p className={styles.links}>
              {g.links.map((l) => (
                <a
                  key={l.href}
                  href={l.href}
                  target="_blank"
                  rel="noopener"
                  className={styles.link}
                >
                  {l.label} ↗
                </a>
              ))}
            </p>
            {items.length ? (
              <ul className={styles.items}>
                {items.map((i) => (
                  <li key={i.id}>
                    <label
                      className={styles.item}
                      data-done={done.has(i.id) || undefined}
                    >
                      <input
                        type="checkbox"
                        checked={done.has(i.id)}
                        onChange={() => toggle(i.id)}
                      />
                      <span>
                        {i.text}{" "}
                        <span className={styles.source}>({i.source})</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.empty}>
                Ebben a részben minden ki van pipálva.
              </p>
            )}
          </section>
        );
      })}

      <button type="button" className={styles.clear} onClick={clear}>
        Pipák törlése
      </button>
    </>
  );
}
