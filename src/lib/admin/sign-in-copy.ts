// The sign-in screen's words and the code box helper (§9.2): kept apart from sign-in.ts, whose codes and sessions
// need Node's crypto, so the browser never downloads a crypto stand-in (10.2).

export const SIGN_IN_COPY = {
  title: "Sign in",
  intro:
    "Your email address — I will send a six-digit code. There is no password to forget.",
  send: "Send me a code",
  checkTitle: "Check your email",
  checkIntro: (email: string) =>
    `I have sent a six-digit code to ${email}. It works for ten minutes.`,
  signIn: "Sign in",
  resend: "Resend the code",
  restart: "Wrong address? Start again",
  whyTitle: "Why there is no password",
  why: "A code sent to your inbox is harder to lose than a password and cannot be guessed. The session lasts thirty days on a device you trust.",
  emailMissing: "Please give your email address.",
  emailInvalid: "That does not look like a full email address.",
  tooMany: "Too many codes asked for — try again in an hour.",
  wrong: (left: number) =>
    `That code is not right — ${left === 1 ? "1 try" : `${left} tries`} left.`,
  usedUp: "That code is used up. Nothing has been signed in.",
  newCode: "Send me a new code",
  expired: "That code has run out.",
  incomplete: "Please type all six digits.",
  again: "For safety, please sign in again.",
  owner: "That page is for the owner.",
  failed: "Nothing was sent — please try again.",
} as const;

/** Only digits, at most six (a pasted “419 270” or “419-270” fills all six boxes). */
export const codeDigits = (typed: string) =>
  typed.replace(/\D/g, "").slice(0, 6);
