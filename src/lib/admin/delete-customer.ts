// Delete this customer (§9.17, §10.10) and Delete this enquiry (§9.10): the words, and why Delete is not offered yet.
import { formatAdminMoney } from "@/lib/money";

/** What an order of a deleted customer shows instead of the name (§9.17), and what the send log shows (WHO). */
export const DELETED_CUSTOMER = "Deleted customer";

/** An order whose customer was deleted: the name is replaced and the address cleared. */
export const isDeletedCustomer = (o: { customerName: string; email: string }) =>
  o.customerName === DELETED_CUSTOMER && o.email === "";

/** The first thing that stops a deletion, in the order §9.17 lists them. */
export type Blocker =
  | { kind: "upcoming" }
  | { kind: "refund" }
  | { kind: "hand"; pence: number }
  | { kind: "due"; number: string; pence: number };

const money = (p: number) => formatAdminMoney(p, "breakdown");

export const DELETE_WORDS = {
  button: "Delete this customer",
  blocked: (b: Blocker) =>
    b.kind === "upcoming"
      ? "Cancel or complete their upcoming order first."
      : b.kind === "refund"
        ? "Wait until their refund has gone through."
        : b.kind === "hand"
          ? `Record the ${money(b.pence)} you give back by hand first.`
          : `${b.number} still has ${money(b.pence)} to pay — settle it first.`,
  confirm: (name: string) =>
    `Delete everything about ${name}? Orders are kept without their name, e-mail, phone and address, because tax law needs them for 6 years. This cannot be undone.`,
  yes: "Delete their data",
  no: "Keep it",
  enquiryButton: "Delete this enquiry",
  enquiryConfirm:
    "Delete this enquiry and its pictures? This cannot be undone.",
  /** Not written in the docs (Proposal): the confirm's button for Delete this enquiry. */
  enquiryYes: "Delete it",
  failed: "Nothing was deleted — something went wrong. Try again.",
  /** The order's HISTORY (Proposal). */
  history: "Deleted the customer’s data — the order is kept for tax",
} as const;

/** A HISTORY line that carries the customer's details (name, address, inscription…) keeps only its first part. */
export function scrubHistory(what: string) {
  return /^(Changed the order|Edited the order|Change waiting for)\b/.test(what)
    ? what.split(" · ")[0]
    : what;
}
