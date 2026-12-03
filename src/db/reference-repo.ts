// Year-numbered references for enquiries and complaints (§10.7), apart from the rest so the deploy step can use it.
import { sql } from "drizzle-orm";
import type { connect } from "./client";
import { referenceCounters } from "./schema";

type Db = ReturnType<typeof connect>["db"];
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** The next BBL-YYYY-{kind}-NNNN of the year (§10.7). */
export async function nextReference(
  tx: Db | Tx,
  kind: "E" | "C",
  year: number,
) {
  const [row] = await tx
    .insert(referenceCounters)
    .values({ kind, year, last: 1 })
    .onConflictDoUpdate({
      target: [referenceCounters.kind, referenceCounters.year],
      set: { last: sql`${referenceCounters.last} + 1` },
    })
    .returning({ last: referenceCounters.last });
  return `BBL-${year}-${kind}-${String(row.last).padStart(4, "0")}`;
}
