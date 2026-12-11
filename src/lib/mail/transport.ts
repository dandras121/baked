// Sending (§8.4): Postmark on the live site only; everywhere else every e-mail stays in the site's own outbox
// (/dev/mail), so no customer is ever written to from development or a preview (CLAUDE.md §3, Bohoka 2026-11-06 1A).

import { mayWriteTo } from "@/lib/staging";

export type Outgoing = {
  from: string;
  to: string;
  replyTo?: string | null;
  subject: string;
  html: string;
  text: string;
  stream: "transactional" | "broadcast";
  headers?: Record<string, string>;
  attachments?: { name: string; base64: string; contentType: string }[];
};

export type Sent =
  | { ok: true; id: string }
  | {
      ok: false;
      error: string;
      retry: boolean;
      /** Postmark refused it: the address is inactive (a hard bounce or a spam complaint earlier, §8.4). */
      inactive?: boolean;
    };

export type Transport = {
  name: "outbox" | "postmark";
  send(m: Outgoing): Promise<Sent>;
  /** Lets the provider send to an address it stopped after a bounce (Fix and send, §8.4). */
  reactivate?(address: string): Promise<void>;
};

const outbox: Transport = {
  name: "outbox",
  async send() {
    return {
      ok: true,
      id: `outbox-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    };
  },
};

function postmark(token: string): Transport {
  return {
    name: "postmark",
    async send(m) {
      try {
        const res = await fetch("https://api.postmarkapp.com/email", {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            "X-Postmark-Server-Token": token,
          },
          body: JSON.stringify({
            From: m.from,
            To: m.to,
            ReplyTo: m.replyTo ?? undefined,
            Subject: m.subject,
            HtmlBody: m.html,
            TextBody: m.text,
            MessageStream: m.stream === "broadcast" ? "broadcast" : "outbound",
            Headers: Object.entries(m.headers ?? {}).map(([Name, Value]) => ({
              Name,
              Value,
            })),
            // No open or click tracking in any e-mail (§8.4 Tracking).
            Attachments: (m.attachments ?? []).map((a) => ({
              Name: a.name,
              Content: a.base64,
              ContentType: a.contentType,
            })),
            TrackOpens: false,
            TrackLinks: "None",
          }),
        });
        const body = (await res.json().catch(() => ({}))) as {
          MessageID?: string;
          ErrorCode?: number;
          Message?: string;
        };
        if (res.ok && !body.ErrorCode)
          return { ok: true, id: body.MessageID ?? "" };
        // 406: the recipient is inactive (a hard bounce or a spam complaint) — counted as a hard bounce, no retry.
        return {
          ok: false,
          error:
            `${res.status} ${body.ErrorCode ?? ""} ${body.Message ?? ""}`.trim(),
          retry: body.ErrorCode !== 406 && res.status !== 422,
          inactive: body.ErrorCode === 406,
        };
      } catch (e) {
        return { ok: false, error: String(e), retry: true };
      }
    },
    async reactivate(address) {
      const headers = {
        Accept: "application/json",
        "X-Postmark-Server-Token": token,
      };
      const res = await fetch(
        `https://api.postmarkapp.com/bounces?count=50&offset=0&inactive=true&emailFilter=${encodeURIComponent(address)}`,
        { headers },
      );
      const body = (await res.json().catch(() => ({}))) as {
        Bounces?: { ID: number; Email: string; CanActivate?: boolean }[];
      };
      for (const b of body.Bounces ?? [])
        if (
          b.CanActivate !== false &&
          b.Email.toLowerCase() === address.toLowerCase()
        )
          await fetch(`https://api.postmarkapp.com/bounces/${b.ID}/activate`, {
            method: "PUT",
            headers,
          });
    },
  };
}

/**
 * Postmark only with its token and BBL_MAIL_LIVE=1 (set at launch, 11.x); the outbox otherwise. On staging (and
 * wherever BBL_MAIL_ONLY_TO is set) only the listed addresses go through Postmark; every other e-mail stays in the
 * outbox (src/lib/staging.ts), so a test there never writes to a real customer.
 */
export function mailTransport(): Transport {
  const token = process.env.POSTMARK_SERVER_TOKEN;
  if (!token || process.env.BBL_MAIL_LIVE !== "1") return outbox;
  const live = postmark(token);
  return {
    ...live,
    send: (m) => (mayWriteTo(m.to) ? live.send(m) : outbox.send(m)),
  };
}

/** From “Baked by Linda <info@bakedbylinda.co.uk>” (§8.4 Sender). */
export const mailFrom = () =>
  process.env.MAIL_FROM || "Baked by Linda <info@bakedbylinda.co.uk>";
