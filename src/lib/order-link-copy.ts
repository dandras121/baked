// The words of the status link pages (§6.1, §6.7): kept apart from order-link.ts, whose signing needs Node's
// crypto, so the browser never downloads a crypto stand-in (10.2: CSP and page weight).

/** Card copy (§6.1; the first state is not drawn, Proposal copy; A is `1199:9211`). */
export const LINK_COPY = {
  title: "Open your order",
  intro: {
    postcode:
      "To keep your details private, put in the postcode the cake is going to.",
    phone:
      "To keep your details private, put in the last four digits of the phone number you ordered with.",
  },
  label: {
    postcode: "Delivery postcode",
    phone: "Last four digits of your phone number",
  },
  open: "Open my order",
  retry: "Try again",
  wrongTitle: "Nothing has opened yet",
  wrong: {
    postcode: (phone: string) =>
      `This link only unlocks once the postcode matches the order on file. Check what you typed above, or call me on ${phone} and I’ll find your order for you.`,
    phone: (phone: string) =>
      `This link only unlocks once the last four digits match the phone number on the order. Check what you typed above, or call me on ${phone} and I’ll find your order for you.`,
  },
  locked: (phone: string) =>
    `Nothing has opened yet — too many tries. Wait 15 minutes, or call me on ${phone}.`,
  empty: {
    postcode: "Put in the delivery postcode first — nothing has opened yet.",
    phone: "Put in the last four digits first — nothing has opened yet.",
  },
  call: (phone: string) => `Call ${phone}`,
  expiredEyebrow: "This link has expired",
  expiredTitle: "Let me send you a new one",
  expiredText:
    "Order links work until 30 days after your date. Put in the e-mail you ordered with and, if you have an order still open, a fresh link arrives in a minute. For an older order, e-mail or call me.",
  emailLabel: "Email",
  send: "Send me a new link",
  /** Under the button in D (1037:9232). */
  noPassword: "No password and no account — the link is the key.",
  sentTitle: "New link sent",
  sentText: "Check your inbox — it usually arrives within a minute.",
  find: "Find my order",
  /** B “Too many requests” (1199:9227). */
  tooManyTitle: "Nothing new has been sent",
  tooManyAddress: (phone: string) =>
    `You’ve asked three times in the last hour, so a fourth won’t go out until it resets. If that address has an order, the link already in your inbox still opens it — or ring me on ${phone}.`,
  tooManyConnection: (phone: string) =>
    `There have been too many requests from this connection in the last hour — try again later, or ring me on ${phone}.`,
  emailInvalid: "Put in the e-mail you ordered with — nothing was sent.",
} as const;
