import type { Metadata } from "next";
import { connection } from "next/server";
import { SettingsScreen } from "@/components/admin/settings/settings-screen";
import { connect, databaseUrl } from "@/db/client";
import { readSettings } from "@/db/settings-repo";
import { settingsToForm } from "@/lib/admin/settings-form";
import { requireMember } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Settings" };
export const instant = false;

/** When this page was asked for: the form's key, so every visit starts from the saved values. */
const visitStamp = () => Date.now();

// Settings (§9.14; 944:8627, phone 1251:9944) — Owner only.
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  await connection();
  await requireMember("owner");
  if (!databaseUrl()) return null;
  const { saved } = await searchParams;
  const visit = visitStamp();
  const { db, close } = connect();
  try {
    return (
      <SettingsScreen
        key={visit}
        initial={settingsToForm(await readSettings(db))}
        saved={Boolean(saved)}
      />
    );
  } finally {
    await close();
  }
}
