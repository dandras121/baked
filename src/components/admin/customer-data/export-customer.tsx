"use client";

import { buttonClasses } from "@/components/ui/button";

const EXPORT_LABEL = "Export this customer’s data";

/** Export this customer’s data (§9.17): a download of the ZIP for the record's e-mail address. */
export function ExportCustomer({
  from,
  variant = "outline",
  className,
}: {
  from: { order: string } | { enquiry: string } | { complaint: string };
  variant?: "solid" | "outline";
  className?: string;
}) {
  const [key, ref] = Object.entries(from)[0];
  return (
    <a
      href={`/admin/customer-data?${new URLSearchParams({ [key]: ref })}`}
      download
      data-pressable
      className={`${buttonClasses({ variant })} ${className ?? ""}`}
    >
      {EXPORT_LABEL}
    </a>
  );
}
