import { connect, databaseUrl } from "@/db/client";
import { exportOrders } from "@/db/orders-list-repo";
import { readFilter } from "@/lib/admin/orders";
import { csvFileName, ordersCsv } from "@/lib/admin/orders-csv";
import { requireMember } from "@/lib/admin/session";
import { londonDate } from "@/lib/london-time";

// Export CSV (§9.17) — Owner only: the orders the Orders list's filter and search match, as a download.
export async function GET(request: Request) {
  await requireMember("owner");
  const sp = new URL(request.url).searchParams;
  const filter = readFilter(sp.get("filter") ?? undefined, true);
  const q = (sp.get("q") ?? "").trim().slice(0, 80);
  const today = londonDate(new Date());
  if (!databaseUrl()) return new Response("No database", { status: 503 });
  const { db, close } = connect();
  try {
    const list = await exportOrders(db, {
      filter,
      q: q.length >= 2 ? q : "",
      today,
    });
    return new Response(ordersCsv(list), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${csvFileName(today)}"`,
        "Cache-Control": "no-store",
      },
    });
  } finally {
    await close();
  }
}
