// Server logs carry no personal data and no tokens (§10.14). A database error says which query failed and with
// which values (e-mail addresses, names, notes), so only the kind of error, its short message and where it
// happened are logged; anything that looks like an e-mail address or a long token is masked as well.

const EMAIL = /[^\s@"'<>(),;:]+@[^\s@"'<>(),;:]+\.[a-z]{2,}/gi;
const TOKEN = /\b[A-Za-z0-9_-]{24,}\b/g;
const PHONE = /\+?\d[\d ]{8,}\d/g;

/** Masks what could identify a customer or open a page. */
export function scrub(text: string): string {
  return text
    .replace(EMAIL, "[e-mail]")
    .replace(TOKEN, "[token]")
    .replace(PHONE, "[number]");
}

type Failure = {
  name?: string;
  code?: string;
  message?: string;
  stack?: string;
  cause?: unknown;
};

/** One line: the error's kind and message (a failed query's values left out), then where in the code. */
export function describeError(e: unknown): string {
  if (!(e instanceof Error) && (typeof e !== "object" || e === null))
    return scrub(String(e)).slice(0, 300);
  const err = e as Failure;
  // Drizzle wraps the driver's error: “Failed query: … params: …” — the driver's own error is the useful part.
  const inner = (
    err.cause && typeof err.cause === "object" ? err.cause : err
  ) as Failure;
  const message = (inner.message ?? "")
    .split(/\nparams:/)[0]
    .replace(/^Failed query: [\s\S]*$/, "Failed query");
  const head = `${inner.name ?? err.name ?? "Error"}${inner.code ? ` ${inner.code}` : ""}: ${scrub(message).slice(0, 300)}`;
  const at = (err.stack ?? "")
    .split("\n")
    .filter((l) => l.trim().startsWith("at "))
    .slice(0, 4)
    .map((l) => l.trim())
    .join(" | ");
  return at ? `${head} (${at})` : head;
}

export function logError(where: string, e?: unknown) {
  console.error(e === undefined ? where : `${where}: ${describeError(e)}`);
}

export function logWarning(where: string, e?: unknown) {
  console.warn(e === undefined ? where : `${where}: ${describeError(e)}`);
}
