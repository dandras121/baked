import { notFound } from "next/navigation";
import { connection } from "next/server";
import { simulatedGoogle } from "@/lib/google/oauth";
import { SIM } from "@/lib/google/simulated";

export const instant = false;

// The simulated Google sign-in (development and previews only): Allow returns a code, Cancel “access_denied”.
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ redirect_uri?: string; state?: string }>;
}) {
  await connection();
  if (!simulatedGoogle()) notFound();
  const { redirect_uri, state = "" } = await searchParams;
  if (!redirect_uri || !redirect_uri.endsWith("/api/google/callback"))
    notFound();
  const to = (q: Record<string, string>) =>
    `${redirect_uri}?${new URLSearchParams({ ...q, state })}`;
  return (
    <main
      style={{
        maxWidth: 480,
        margin: "48px auto",
        padding: 16,
        fontFamily: "sans-serif",
      }}
    >
      <h1>Simulated Google</h1>
      <p>
        Baked by Linda wants to manage your Google Business Profile (read your
        reviews). This is a stand-in for development — the live site uses Google
        itself.
      </p>
      <p>Signed in as {SIM.email}.</p>
      <ul>
        <li>
          <a href={to({ code: SIM.codes.one })}>
            Allow (an account with one business)
          </a>
        </li>
        <li>
          <a href={to({ code: SIM.codes.two })}>
            Allow (an account with two businesses)
          </a>
        </li>
        <li>
          <a href={to({ error: "access_denied" })}>Cancel</a>
        </li>
      </ul>
    </main>
  );
}
