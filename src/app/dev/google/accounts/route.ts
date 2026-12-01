import { NextResponse } from "next/server";
import { notHere, off, SIM, who } from "@/lib/google/simulated";

export async function GET(req: Request) {
  if (off()) return notHere();
  if (!who(req)) return NextResponse.json({}, { status: 401 });
  return NextResponse.json({
    accounts: [{ name: SIM.account, accountName: "Linda" }],
  });
}
