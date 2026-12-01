"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  chooseBusinessAction,
  disconnectAction,
  firstSyncAction,
} from "@/app/admin/(shell)/testimonials/actions";
import form from "@/components/admin/add-order/add-order.module.css";
import { Button } from "@/components/ui/button";
import { Overlay } from "@/components/ui/overlay";
import type { Connection } from "@/db/google-connection-repo";
import styles from "./reviews.module.css";

const SAME_WORDS =
  "Every review with text shows on the home page exactly as on Google — nothing can be hidden or edited here.";

/** Where the reviews come from without a connection (§11.4). */
function fallbackWords(source: "places" | "fixture" | null) {
  if (source === "places")
    return `Not connected yet: showing the 5 reviews Google shares without a connection. ${SAME_WORDS}`;
  if (source === "fixture")
    return "Sample reviews for development and previews. The live site shows your own Google reviews once Google is connected — nothing can be hidden or edited here.";
  return "Not set up yet: your Google reviews appear here and on the home page once Google is connected.";
}

/** The words after coming back from Google (?google=…). */
const BACK: Record<string, string> = {
  denied: "Google was not connected — you cancelled on Google's page.",
  failed: "Google could not be connected — nothing changed. Please try again.",
  "no-business":
    "That Google account manages no business — sign in with the account that owns your Business Profile.",
  off: "Connect Google is not set up on this site yet.",
};

/**
 * The info box (§9.12 Connect Google; 1797:12951): connected — “These come straight from your Google Business
 * Profile …  Connected as {e-mail} · Disconnect”; signed in with several businesses — which one; not connected — where
 * the reviews come from now, and Connect Google (Owner, once).
 */
export function ConnectBox({
  connection,
  connectable,
  source,
  google,
}: {
  connection: Connection | null;
  connectable: boolean;
  source: "places" | "fixture" | null;
  google: string | null;
}) {
  const router = useRouter();
  const [choice, setChoice] = useState(connection?.choices[0]?.location ?? "");
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<string | null>(
    google ? (BACK[google] ?? null) : null,
  );
  const [leaving, setLeaving] = useState(false);
  const synced = useRef(false);

  // Just connected with one business: its reviews now, once.
  useEffect(() => {
    if (google !== "connected" || !connection?.location || synced.current)
      return;
    synced.current = true;
    void firstSyncAction().then(() =>
      router.replace("/admin/testimonials?google=synced"),
    );
  }, [google, connection, router]);

  if (connection?.location)
    return (
      <div className={styles.info}>
        <p className={styles.infoText}>
          These come straight from your Google Business Profile, newest first.{" "}
          {SAME_WORDS} Connected as {connection.email}
          {connection.title ? ` (${connection.title})` : ""} ·{" "}
          <button
            type="button"
            className={styles.inlineButton}
            onClick={() => setLeaving(true)}
          >
            Disconnect
          </button>
        </p>
        {google === "connected" && (
          <p className={styles.infoText} role="status">
            Connected — fetching your reviews…
          </p>
        )}
        <Overlay
          open={leaving}
          onClose={() => setLeaving(false)}
          title="Disconnect Google?"
          description="The site stops reading your reviews from Google. The ones shown now stay until the next check; connect again at any time."
          classNames={{ body: styles.dialogBody }}
        >
          <Button
            busy={busy}
            busyLabel="Disconnecting"
            onClick={async () => {
              setBusy(true);
              await disconnectAction();
              setBusy(false);
              setLeaving(false);
              router.replace("/admin/testimonials?google=disconnected");
            }}
          >
            Disconnect
          </Button>
          <Button variant="outline" onClick={() => setLeaving(false)}>
            Keep it
          </Button>
        </Overlay>
      </div>
    );

  if (connection)
    return (
      <form
        className={styles.info}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setLine(null);
          const r = await chooseBusinessAction(choice);
          setBusy(false);
          if (r.kind === "done")
            router.replace("/admin/testimonials?google=synced");
          else
            setLine(
              r.kind === "signed-out"
                ? "You are signed out — sign in again."
                : "That did not work — please try again.",
            );
        }}
      >
        <fieldset className={form.pillSet}>
          <legend className={styles.infoText}>
            Connected as {connection.email}. Which business&apos;s reviews
            should the site show?
          </legend>
          <div className={styles.choices}>
            {connection.choices.map((b) => (
              <label key={b.location} className={styles.choice}>
                <input
                  type="radio"
                  name="business"
                  checked={choice === b.location}
                  onChange={() => setChoice(b.location)}
                />
                <span>
                  <strong>{b.title}</strong>
                  {b.address ? ` — ${b.address}` : ""}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <Button type="submit" busy={busy} busyLabel="Saving">
          Use this business
        </Button>
        {line && (
          <p className={styles.error} role="alert">
            {line}
          </p>
        )}
      </form>
    );

  return (
    <div className={styles.info}>
      <p className={styles.infoText}>{fallbackWords(source)}</p>
      {connectable && (
        // A full page visit to Google's sign-in (not a client-side navigation).
        // eslint-disable-next-line @next/next/no-html-link-for-pages -- it leaves the site for Google
        <a className={styles.connect} href="/api/google/connect">
          Connect Google
        </a>
      )}
      {google === "disconnected" && (
        <p className={styles.infoText} role="status">
          Disconnected — Google no longer shares your reviews with the site.
        </p>
      )}
      {line && (
        <p className={styles.error} role="alert">
          {line}
        </p>
      )}
    </div>
  );
}
