import { NextResponse } from "next/server";
import { notHere, off } from "@/lib/google/simulated";

export async function POST() {
  if (off()) return notHere();
  return NextResponse.json({});
}
