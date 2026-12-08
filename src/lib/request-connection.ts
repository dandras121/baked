// The visitor's connection for the per-connection limits (§10.9), as a salted hash: the address is never stored.
import { headers } from "next/headers";
import { connectionKey } from "@/db/contact-repo";

export async function requestConnection(): Promise<string> {
  const h = await headers();
  const ip =
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip") ||
    "unknown";
  return connectionKey(ip);
}
