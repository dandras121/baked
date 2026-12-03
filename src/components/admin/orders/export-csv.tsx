"use client";

import { buttonClasses } from "@/components/ui/button";

/** Export CSV (§9.17): a plain download of every order the list's filter and search match. */
export function ExportCsv({
  filter,
  q,
  className,
}: {
  filter: string;
  q: string;
  className?: string;
}) {
  const u = new URLSearchParams();
  if (filter !== "all") u.set("filter", filter);
  if (q) u.set("q", q);
  return (
    <a
      href={`/admin/orders/export${u.size ? `?${u}` : ""}`}
      download
      data-pressable
      className={`${buttonClasses({ variant: "outline" })} ${className ?? ""}`}
    >
      Export CSV
    </a>
  );
}
