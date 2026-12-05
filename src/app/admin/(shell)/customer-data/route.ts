import { connect, databaseUrl } from "@/db/client";
import {
  customerZipName,
  exportCustomerData,
  type CustomerFrom,
} from "@/db/customer-data-repo";
import { requireMember } from "@/lib/admin/session";
import { londonDate } from "@/lib/london-time";

// Export this customer’s data (§9.17) — Owner only: ?order=, ?enquiry= or ?complaint= names the record; the e-mail
// address is looked up from it, so it never appears in a URL or a log.
export async function GET(request: Request) {
  const { member } = await requireMember("owner");
  const sp = new URL(request.url).searchParams;
  const ref = (k: string) => (sp.get(k) ?? "").trim().slice(0, 40);
  const from: CustomerFrom | null = ref("order")
    ? { order: ref("order") }
    : ref("enquiry")
      ? { enquiry: ref("enquiry") }
      : ref("complaint")
        ? { complaint: ref("complaint") }
        : null;
  if (!from) return new Response("Not found", { status: 404 });
  if (!databaseUrl()) return new Response("No database", { status: 503 });
  const { db, close } = connect();
  try {
    const now = new Date();
    const file = await exportCustomerData(db, from, member, now);
    if (!file) return new Response("Not found", { status: 404 });
    return new Response(new Uint8Array(file), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${customerZipName(londonDate(now))}"`,
        "Cache-Control": "no-store",
      },
    });
  } finally {
    await close();
  }
}
