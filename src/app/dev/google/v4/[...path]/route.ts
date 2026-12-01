import { NextResponse } from "next/server";
import { notHere, off, reviewsPage, SIM, who } from "@/lib/google/simulated";

/** The simulated reviews API: GET v4/accounts/101/locations/{l}/reviews — the sample reviews, 50 a page. */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  if (off()) return notHere();
  if (!who(req)) return NextResponse.json({}, { status: 401 });
  const path = (await params).path.join("/");
  if (!new RegExp(`^${SIM.account}/locations/20[12]/reviews$`).test(path))
    return notHere();
  return NextResponse.json(
    reviewsPage(new URL(req.url).searchParams.get("pageToken")),
  );
}
