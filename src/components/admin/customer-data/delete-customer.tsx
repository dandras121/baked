"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import {
  deleteCustomerAction,
  deleteEnquiryAction,
  type DeleteOutcome,
} from "@/app/admin/(shell)/customer-data/actions";
import { Button } from "@/components/ui/button";
import { Overlay } from "@/components/ui/overlay";
import { DELETE_WORDS as W } from "@/lib/admin/delete-customer";
import styles from "./delete-customer.module.css";

type From = { order: string } | { enquiry: string } | { complaint: string };

/**
 * Delete this customer (§9.17) — or, for an enquiry without an e-mail, Delete this enquiry (§9.10): disabled with
 * the reason under it while something is still open; otherwise a confirm, then the page shows what is left (or `after`).
 */
export function DeleteCustomer({
  from,
  name,
  blocked,
  enquiryOnly = false,
  after,
  block = false,
  className,
}: {
  /** Full width (the order's Actions column); otherwise as wide as its words. */
  block?: boolean;
  from: From;
  name: string;
  /** Why it cannot be done yet (the button is then disabled), or null. */
  blocked: string | null;
  /** An enquiry without an e-mail address: Delete this enquiry. */
  enquiryOnly?: boolean;
  /** Where to go once deleted (the record is gone); the page is refreshed when not given. */
  after?: string;
  className?: string;
}) {
  const router = useRouter();
  const why = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<string | null>(null);

  async function go() {
    setBusy(true);
    setLine(null);
    let r: DeleteOutcome;
    try {
      r = enquiryOnly
        ? await deleteEnquiryAction(Object.values(from)[0])
        : await deleteCustomerAction(from);
    } catch {
      r = { kind: "failed" };
    }
    setBusy(false);
    if (r.kind === "signed-out") return router.push("/admin/sign-in");
    if (r.kind === "failed") return setLine(W.failed);
    if (r.kind === "blocked") {
      setOpen(false);
      return router.refresh();
    }
    setOpen(false);
    if (after) router.push(after);
    else router.refresh();
  }

  return (
    <>
      <div className={`${styles.wrap} ${className ?? ""}`}>
        <Button
          variant="outline"
          className={block ? styles.block : undefined}
          disabled={blocked !== null}
          aria-describedby={blocked ? why : undefined}
          onClick={() => setOpen(true)}
        >
          {enquiryOnly ? W.enquiryButton : W.button}
        </Button>
        {blocked && (
          <p id={why} className={styles.why}>
            {blocked}
          </p>
        )}
      </div>
      <Overlay
        open={open}
        onClose={() => setOpen(false)}
        title={enquiryOnly ? W.enquiryConfirm : W.confirm(name)}
        classNames={{ body: styles.body }}
      >
        {line && (
          <p className={styles.error} role="alert">
            {line}
          </p>
        )}
        <div className={styles.buttons}>
          <Button busy={busy} onClick={go}>
            {enquiryOnly ? W.enquiryYes : W.yes}
          </Button>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {W.no}
          </Button>
        </div>
      </Overlay>
    </>
  );
}
