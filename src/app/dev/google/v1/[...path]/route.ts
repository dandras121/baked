import { NextResponse } from "next/server";
import { notHere, off, SIM, who } from "@/lib/google/simulated";

/** The simulated Business Information API: GET v1/accounts/101/locations. */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  if (off()) return notHere();
  const account = who(req);
  if (!account) return NextResponse.json({}, { status: 401 });
  if ((await params).path.join("/") !== `${SIM.account}/locations`)
    return notHere();
  return NextResponse.json({
    locations: account === "one" ? SIM.businesses.slice(0, 1) : SIM.businesses,
  });
}
