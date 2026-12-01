import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { memberForSave } from "@/lib/admin/session";
import { authUrl, googleConfig, STATE_COOKIE } from "@/lib/google/oauth";

/**
 * GET /api/google/connect (§9.12 Connect Google, Owner): to Google's sign-in, with a one-time state kept in an httpOnly
 * cookie for ten minutes (the callback checks it).
 */
export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  const back = (q: string) =>
    NextResponse.redirect(`${origin}/admin/testimonials?google=${q}`, 303);
  if (!(await memberForSave("owner")))
    return NextResponse.redirect(`${origin}/admin/sign-in`, 303);
  const c = googleConfig(origin);
  if (!c) return back("off");
  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(authUrl(c, origin, state), 303);
  res.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: origin.startsWith("https:"),
    sameSite: "lax",
    path: "/api/google",
    maxAge: 600,
  });
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}
