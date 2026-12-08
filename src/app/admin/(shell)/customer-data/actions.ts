"use server";

import { logError } from "@/lib/log";
import { revalidatePath } from "next/cache";
import { connect } from "@/db/client";
import type { CustomerFrom } from "@/db/customer-data-repo";
import {
  deleteCustomer,
  deleteEnquiry,
  type DeleteResult,
} from "@/db/delete-customer-repo";
import { memberForSave } from "@/lib/admin/session";
import { gateway } from "@/lib/payments";

export type DeleteOutcome =
  DeleteResult | { kind: "signed-out" } | { kind: "failed" };

/** Delete this customer (§9.17, Owner): checked again here; the open payment links' PaymentIntents are cancelled. */
export async function deleteCustomerAction(
  from: CustomerFrom,
): Promise<DeleteOutcome> {
  const member = await memberForSave("owner");
  if (!member) return { kind: "signed-out" };
  const { db, close } = connect();
  try {
    const r = await deleteCustomer(db, gateway(), from, member);
    revalidatePath("/admin", "layout");
    return r;
  } catch (e) {
    logError("delete customer", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}

/** Delete this enquiry (§9.10, Owner): an enquiry without an e-mail address, with its pictures. */
export async function deleteEnquiryAction(
  reference: string,
): Promise<DeleteOutcome> {
  const member = await memberForSave("owner");
  if (!member) return { kind: "signed-out" };
  const { db, close } = connect();
  try {
    const ok = await deleteEnquiry(db, reference, member);
    revalidatePath("/admin", "layout");
    return ok ? { kind: "deleted" } : { kind: "gone" };
  } catch (e) {
    logError("delete enquiry", e);
    return { kind: "failed" };
  } finally {
    await close();
  }
}
