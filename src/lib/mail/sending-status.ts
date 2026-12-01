// The “Sending” card (§9.16, §11.5): the domain the e-mails come from and whether its SPF, DKIM and DMARC records
// are there — read from DNS, read-only. DKIM needs the selector Postmark gives when the domain is added
// (MAIL_DKIM_SELECTOR); without it that row says “not checked”.
import { resolveTxt } from "node:dns/promises";
import { mailFrom } from "./transport";

export type RecordState = "set" | "missing" | "not checked";
export type SendingStatus = {
  domain: string;
  spf: RecordState;
  dkim: RecordState;
  dmarc: RecordState;
};

type Lookup = (name: string) => Promise<string[][]>;

/** “Baked by Linda <info@bakedbylinda.co.uk>” → “bakedbylinda.co.uk”. */
export const domainOf = (from: string) =>
  (/@([^>\s]+)>?\s*$/.exec(from)?.[1] ?? "").toLowerCase();

const within = <T>(p: Promise<T>, ms: number) =>
  Promise.race([
    p,
    new Promise<never>((_, no) => setTimeout(() => no(new Error("dns")), ms)),
  ]);

async function check(
  lookup: Lookup,
  name: string,
  starts: RegExp,
  ms: number,
): Promise<RecordState> {
  try {
    const rows = await within(lookup(name), ms);
    return rows.some((parts) => starts.test(parts.join("")))
      ? "set"
      : "missing";
  } catch (e) {
    // No such name: the record is not there. Anything else (no answer in time): unknown.
    const code = (e as { code?: string }).code;
    return code === "ENOTFOUND" || code === "ENODATA"
      ? "missing"
      : "not checked";
  }
}

export async function sendingStatus(
  lookup: Lookup = resolveTxt,
  from = mailFrom(),
  selector = process.env.MAIL_DKIM_SELECTOR?.trim(),
  ms = 1500,
): Promise<SendingStatus> {
  const domain = domainOf(from);
  if (!domain)
    return {
      domain: "—",
      spf: "not checked",
      dkim: "not checked",
      dmarc: "not checked",
    };
  const [spf, dkim, dmarc] = await Promise.all([
    check(lookup, domain, /^v=spf1\b/i, ms),
    selector
      ? check(
          lookup,
          `${selector}._domainkey.${domain}`,
          /(^|;)\s*(v=DKIM1|k=rsa|p=)/i,
          ms,
        )
      : Promise.resolve<RecordState>("not checked"),
    check(lookup, `_dmarc.${domain}`, /^v=DMARC1\b/i, ms),
  ]);
  return { domain, spf, dkim, dmarc };
}
