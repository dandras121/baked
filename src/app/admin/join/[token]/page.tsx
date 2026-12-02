import type { Metadata } from "next";
import { connection } from "next/server";
import styles from "@/components/admin/sign-in.module.css";
import { Button } from "@/components/ui/button";
import { connect, databaseUrl } from "@/db/client";
import { openInvite, type OpenInvite } from "@/db/team-invite-repo";
import { firstName, JOIN_WORDS } from "@/lib/admin/team";
import { joinAction } from "./actions";

export const metadata: Metadata = {
  title: "Join the team",
  referrer: "no-referrer",
};
export const instant = false;

// Join the team (§9.2 Invited person; not drawn — built like Sign in, 932:8144 / 1801:13646): opening the link only
// reads it (§8.4); the one button uses it. Token page: noindex, no-referrer (§10.5).
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ failed?: string }>;
}) {
  await connection();
  const { token } = await params;
  const { failed } = await searchParams;
  let invite: OpenInvite | null = null;
  if (databaseUrl()) {
    const { db, close } = connect();
    try {
      invite = await openInvite(db, decodeURIComponent(token));
    } finally {
      await close();
    }
  }
  return (
    <div className={styles.page}>
      <header className={styles.topBar}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-mark.svg" alt="" className={styles.topMark} />
        <span className={styles.topName}>Baked by Linda</span>
        <span className={styles.topAdmin}>Admin</span>
      </header>
      <main className={styles.main}>
        <div className={styles.card}>
          <div className={styles.brand} aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/logo-mark.svg" alt="" className={styles.mark} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/wordmark.svg" alt="" className={styles.wordmark} />
            <span className={styles.admin}>Admin</span>
          </div>
          {invite ? (
            <form action={joinAction} className={styles.form}>
              <h1 className={styles.title}>{JOIN_WORDS.title(invite.role)}</h1>
              <p className={styles.intro}>
                {JOIN_WORDS.line(firstName(invite.name), invite.email)}
              </p>
              <input
                type="hidden"
                name="token"
                value={decodeURIComponent(token)}
              />
              {failed && (
                <p className={styles.error} role="alert">
                  {JOIN_WORDS.failed}
                </p>
              )}
              <Button type="submit" block>
                {JOIN_WORDS.button}
              </Button>
            </form>
          ) : (
            <div className={styles.form}>
              <h1 className={styles.title}>{JOIN_WORDS.goneTitle}</h1>
              <p className={styles.intro}>{JOIN_WORDS.gone}</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
