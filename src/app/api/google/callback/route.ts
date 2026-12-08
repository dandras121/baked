import { logError } from "@/lib/log";
import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { connect, databaseUrl } from "@/db/client";
import { saveConnection } from "@/db/google-connection-repo";
import { memberForSave } from "@/lib/admin/session";
import {
  accountEmail,
  exchangeCode,
  googleConfig,
  listBusinesses,
  STATE_COOKIE,
} from "@/lib/google/oauth";

const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * GET /api/google/callback (§9.12): Google sends Linda back with a code (or “access_denied”). The state must match
 * the cookie; the code becomes tokens; her e-mail and businesses are read; the connection is kept. Back to Google
 * reviews with ?google=connected · choose · denied · failed.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = url.origin;
  const back = (q: string) => {
    const res = NextResponse.redirect(
      `${origin}/admin/testimonials?google=${q}`,
      303,
    );
    res.cookies.set(STATE_COOKIE, "", { path: "/api/google", maxAge: 0 });
    res.headers.set("Referrer-Policy", "no-referrer");
    return res;
  };
  if (!(await memberForSave("owner")))
    return NextResponse.redirect(`${origin}/admin/sign-in`, 303);
  const cookie = req.headers
    .get("cookie")
    ?.split(/;\s*/)
    .find((c) => c.startsWith(`${STATE_COOKIE}=`))
    ?.slice(STATE_COOKIE.length + 1);
  const state = url.searchParams.get("state") ?? "";
  if (!cookie || !state || !same(cookie, state)) return back("failed");
  if (url.searchParams.get("error")) return back("denied");
  const code = url.searchParams.get("code");
  const c = googleConfig(origin);
  if (!code || !c || !databaseUrl()) return back("failed");
  const { db, close } = connect();
  try {
    const tokens = await exchangeCode(c, origin, code);
    const [email, businesses] = await Promise.all([
      accountEmail(c, tokens.accessToken),
      listBusinesses(c, tokens.accessToken),
    ]);
    if (businesses.length === 0) return back("no-business");
    await saveConnection(db, {
      email,
      refreshToken: tokens.refreshToken,
      businesses,
    });
    revalidatePath("/admin/testimonials");
    return back(businesses.length === 1 ? "connected" : "choose");
  } catch (e) {
    logError("google callback", e);
    return back("failed");
  } finally {
    await close();
  }
}
