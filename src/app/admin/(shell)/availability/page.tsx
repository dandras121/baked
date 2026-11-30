import type { Metadata } from "next";
import { connection } from "next/server";
import { AvailabilityScreen } from "@/components/admin/availability/availability-screen";
import { readAvailability } from "@/db/availability-repo";
import { connect, databaseUrl } from "@/db/client";
import { requireMember } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Availability" };
export const instant = false;

// Availability (§9.11; 942:8513, phone 948:8997) — Owner only.
export default async function Page() {
  await connection();
  await requireMember("owner");
  if (!databaseUrl()) return null;
  const { db, close } = connect();
  try {
    return <AvailabilityScreen a={await readAvailability(db)} />;
  } finally {
    await close();
  }
}
