// Fix and send's words (§9.16): kept apart from bounces.ts (Node's crypto) so the browser never downloads a
// crypto stand-in (10.2).

/** The Fix and send address check (§9.16): one address, as on the order forms. */
export const FIX_WORDS = {
  invalid: "That does not look like a full email address — nothing was sent.",
  sent: (to: string) => `Fixed and sent to ${to}.`,
  gone: "This e-mail can no longer be sent — nothing was sent.",
  failed: "It was not sent — please try again.",
  note: "A bounce means the address is wrong or the mailbox is full. Fixing the address on the order and sending again is usually enough.",
};
