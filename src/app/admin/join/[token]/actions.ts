"use server";

import { logError } from "@/lib/log";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SITE_URL } from "@/app/layout";
import { connect, databaseUrl } from "@/db/client";
import { joinTeam } from "@/db/team-invite-repo";
import { deviceName, SIGN_IN } from "@/lib/admin/sign-in";

/** Join the team (§9.2): the only thing that uses the invite — activates the row and signs this device in. */
export async function joinAction(form: FormData) {
  const token = String(form.get("token") ?? "");
  if (!databaseUrl())
    redirect(`/admin/join/${encodeURIComponent(token)}?failed=1`);
  const h = await headers();
  const city = h.get("x-vercel-ip-city");
  const { db, close } = connect();
  let sessionId = "";
  try {
    const r = await joinTeam(
      db,
      token,
      {
        name: deviceName(h.get("user-agent") ?? ""),
        place: city ? decodeURIComponent(city) : null,
      },
      process.env.SITE_URL
        ? SITE_URL
        : `https://${h.get("host") ?? "localhost"}`,
    );
    if (r.kind === "ok") sessionId = r.sessionId;
  } catch (e) {
    logError("join", e);
    redirect(`/admin/join/${encodeURIComponent(token)}?failed=1`);
  } finally {
    await close();
  }
  // Used, withdrawn or run out in the meantime: the page says so.
  if (!sessionId) redirect(`/admin/join/${encodeURIComponent(token)}`);
  (await cookies()).set(SIGN_IN.cookie, sessionId, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SIGN_IN.sessionDays * 24 * 60 * 60,
  });
  redirect("/admin/today");
}
