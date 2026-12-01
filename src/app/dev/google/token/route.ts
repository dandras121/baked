import { NextResponse } from "next/server";
import { notHere, off, SIM } from "@/lib/google/simulated";

/** The simulated token endpoint: a code → tokens; a refresh token → an access token. */
export async function POST(req: Request) {
  if (off()) return notHere();
  const f = new URLSearchParams(await req.text());
  const pair =
    f.get("code") === SIM.codes.one ||
    f.get("refresh_token") === SIM.refresh.one
      ? "one"
      : f.get("code") === SIM.codes.two ||
          f.get("refresh_token") === SIM.refresh.two
        ? "two"
        : null;
  if (!pair)
    return NextResponse.json({ error: "invalid_grant" }, { status: 400 });
  return NextResponse.json({
    access_token: SIM.access[pair],
    expires_in: 3600,
    ...(f.get("grant_type") === "authorization_code"
      ? { refresh_token: SIM.refresh[pair] }
      : {}),
  });
}
