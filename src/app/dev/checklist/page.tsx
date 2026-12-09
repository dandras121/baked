import type { Metadata } from "next";
import { Checklist } from "./checklist";
import styles from "./checklist.module.css";

export const metadata: Metadata = {
  title: "Ellenőrzőlista — Baked by Linda",
};

/**
 * Slice 10.4b: the motion and accessibility acceptance checklist for Bohoka, in Hungarian, to tick on his phone
 * (ANIMATIONS §9 and every ANIM's acceptance lines). A developer page: 404 on the live site.
 */
export default function ChecklistPage() {
  return (
    <main className={styles.page} lang="hu">
      <h1 className={styles.heading}>
        Mozgás és akadálymentesség — ellenőrzőlista
      </h1>
      <p className={styles.lead}>
        Menj végig a sorokon telefonon és számítógépen, és pipáld ki, amit
        rendben találtál. A pipák csak ebben a böngészőben maradnak meg. Ami nem
        stimmel, azt írd meg a sor elején lévő szavakkal.
      </p>
      <Checklist />
    </main>
  );
}
