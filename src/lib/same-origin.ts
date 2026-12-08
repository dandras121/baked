// CSRF (§10.14) for the few POST addresses that are not server actions (uploads, sign-out). Next.js already refuses
// a server action posted from another site (it compares Origin with the host). A browser always says where a POST
// comes from (Sec-Fetch-Site, or at least Origin), so a request another site makes a visitor's browser send is
// refused; a request with neither header did not come from a browser page, so it cannot carry a visitor's cookies
// by surprise. Webhooks (Stripe, Postmark) and the mail app's one-click unsubscribe do not use this: they come from
// servers and prove themselves otherwise.

export function fromThisSite(req: Request): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site) return site === "same-origin" || site === "none";
  const origin = req.headers.get("origin");
  if (!origin) return true;
  const host =
    req.headers.get("x-forwarded-host") ??
    req.headers.get("host") ??
    new URL(req.url).host;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export const NOT_FROM_THIS_SITE = () =>
  Response.json(
    {
      error: "This request did not come from this site — nothing was changed.",
    },
    { status: 403 },
  );
