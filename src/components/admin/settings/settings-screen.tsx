"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveSettingsAction } from "@/app/admin/(shell)/settings/actions";
import form from "@/components/admin/add-order/add-order.module.css";
import { LeaveGuard } from "@/components/admin/leave-guard";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import type { SettingsErrors, SettingsForm } from "@/lib/admin/settings-form";
import { UK_ALLERGENS, type Allergen } from "@/lib/constants";
import styles from "./settings.module.css";

type TextKey = Exclude<keyof SettingsForm, "kitchenHandles">;
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Settings (§9.14; 944:8627, phone 1251:9944), Owner: PRICES, DELIVERY, BUSINESS DETAILS, ALLERGENS AND SOCIAL as
 * drawn, with the fields of §11.1 (the address in two fields, the town, the kitchen's allergens as tick boxes, the
 * Facebook address and its label). Save applies from the next page load; errors in words under each field.
 */
export function SettingsScreen({
  initial,
  saved,
}: {
  initial: SettingsForm;
  saved: boolean;
}) {
  const router = useRouter();
  const [f, setF] = useState(initial);
  const [errors, setErrors] = useState<SettingsErrors>({});
  const [line, setLine] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const dirty = !done && JSON.stringify(f) !== JSON.stringify(initial);
  const set = <K extends keyof SettingsForm>(k: K, v: SettingsForm[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const save = async () => {
    setBusy(true);
    setLine(null);
    const r = await saveSettingsAction(f);
    setBusy(false);
    if (r.kind === "saved") {
      setDone(true);
      router.replace(`/admin/settings?saved=${Date.now()}`);
    } else if (r.kind === "invalid") {
      setErrors(r.errors);
      setLine("Nothing was saved — see the fields marked below.");
    } else
      setLine(
        r.kind === "signed-out"
          ? "You are signed out — sign in again. Nothing was saved."
          : "Nothing was saved — please try again.",
      );
  };

  const field = (
    k: TextKey,
    label: string,
    o: {
      hint?: string;
      wide?: boolean;
      short?: boolean;
      inputMode?: "email" | "tel" | "decimal";
    } = {},
  ) => (
    <div
      className={`${form.field} ${o.wide ? styles.wide : ""} ${o.short ? styles.short : ""}`}
    >
      <label htmlFor={`s-${k}`} className={form.label}>
        {label}
      </label>
      <input
        id={`s-${k}`}
        className={form.input}
        value={f[k]}
        inputMode={o.inputMode}
        aria-invalid={errors[k] ? true : undefined}
        aria-describedby={[o.hint ? `s-${k}-hint` : "", `s-${k}-error`]
          .filter(Boolean)
          .join(" ")}
        onChange={(e) => set(k, e.target.value)}
      />
      {o.hint && (
        <span id={`s-${k}-hint`} className={styles.hint}>
          {o.hint}
        </span>
      )}
      <FieldError id={`s-${k}-error`} message={errors[k] ?? null} />
    </div>
  );
  const toggle = (a: Allergen) =>
    set(
      "kitchenHandles",
      f.kitchenHandles.includes(a)
        ? f.kitchenHandles.filter((x) => x !== a)
        : [...f.kitchenHandles, a],
    );

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <LeaveGuard dirty={dirty} />
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>Settings</h1>
          <p className={styles.subtitle}>
            These feed the site, the footer and the legal pages.
          </p>
        </div>
        <Button
          type="submit"
          className={styles.save}
          busy={busy}
          busyLabel="Saving"
        >
          Save
        </Button>
      </div>
      {saved && !line && !dirty && (
        <p className={styles.saved} role="status">
          Saved — the site shows it from the next page load.
        </p>
      )}
      {line && (
        <p className={styles.alert} role="alert">
          {line}
        </p>
      )}

      <div className={styles.grid}>
        <section className={styles.card} aria-labelledby="s-prices">
          <h2 id="s-prices" className={styles.eyebrow}>
            Prices
          </h2>
          {field("bespokeMinimum", "Bespoke starts at", {
            short: true,
            inputMode: "decimal",
          })}
        </section>

        <section className={styles.card} aria-labelledby="s-delivery">
          <h2 id="s-delivery" className={styles.eyebrow}>
            Delivery
          </h2>
          {field("deliveryArea", "Delivery area", { wide: true })}
          <div className={styles.pair}>
            {field("deliveryCharge", "Delivery charge", {
              inputMode: "decimal",
            })}
            {field("secondAttempt", "Second attempt", { inputMode: "decimal" })}
          </div>
          {field("beyondTheArea", "Beyond the area", { wide: true })}
          {field("postcodeDistricts", "Postcode districts we deliver to", {
            wide: true,
            hint: "Step 2 offers delivery when a postcode starts with one of these. Add or remove districts separated by commas.",
          })}
        </section>

        <section
          className={`${styles.card} ${styles.full}`}
          aria-labelledby="s-business"
        >
          <h2 id="s-business" className={styles.eyebrow}>
            Business details
          </h2>
          <div className={styles.columns}>
            {field("tradingName", "Trading name")}
            {field("phone", "Phone", { inputMode: "tel" })}
            {field("addressLine", "Address for service — street and town")}
            {field("email", "Email", { inputMode: "email" })}
            {field("postcode", "Address for service — postcode")}
            {field("town", "Town (as the site says it)")}
            {field("hygieneRating", "Food Hygiene rating")}
            {field("council", "Council (food business registration)")}
            {field("legalName", "Legal name")}
          </div>
          <p className={styles.hint}>
            These are a legal requirement, not decoration — they appear in the
            footer and on every policy page. Changing one changes it everywhere.
          </p>
        </section>

        <section
          className={`${styles.card} ${styles.full}`}
          aria-labelledby="s-social"
        >
          <h2 id="s-social" className={styles.eyebrow}>
            Allergens and social
          </h2>
          <fieldset
            className={styles.allergens}
            aria-describedby="s-kitchenHandles-hint s-kitchenHandles-error"
          >
            <legend className={form.label}>The kitchen also handles</legend>
            <div className={styles.ticks}>
              {UK_ALLERGENS.map((a) => (
                <label key={a} className={styles.tick}>
                  <input
                    type="checkbox"
                    checked={f.kitchenHandles.includes(a)}
                    onChange={() => toggle(a)}
                  />
                  <span>{capital(a)}</span>
                </label>
              ))}
            </div>
            <span id="s-kitchenHandles-hint" className={styles.hint}>
              Shown on every cake page (“Made in a kitchen that also handles …”)
              and on the Allergen information page.
            </span>
            <FieldError
              id="s-kitchenHandles-error"
              message={errors.kitchenHandles ?? null}
            />
          </fieldset>
          <div className={styles.columns}>
            {field("instagram", "Instagram", { hint: "@name or the address" })}
            {field("facebookUrl", "Facebook — the page's address")}
            <span />
            {field("facebookLabel", "Facebook — its name on the site")}
          </div>
          <p className={styles.hint}>
            Used by the social links in the menu, the footer and the home page.
          </p>
        </section>
      </div>
    </form>
  );
}
