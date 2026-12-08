// The headers every response carries (§10.14). The Content Security Policy allows the site itself, Stripe's
// payment fields and wallets (§0.8, rule 4: card data only in Stripe's frames), and the private file store the
// browser uploads pictures to (§10.10). Next.js puts its start-up data in inline scripts, so scripts and styles also
// allow 'unsafe-inline'; nothing else on the site writes inline code. No other site may frame a page.

export type Where = "development" | "preview" | "production" | "local";

/** Where this build runs: `next dev`, a Vercel preview, the live site, or `next start` on a computer (tests). */
export function where(env: NodeJS.ProcessEnv = process.env): Where {
  if (env.NODE_ENV === "development") return "development";
  if (env.VERCEL_ENV === "production") return "production";
  if (env.VERCEL_ENV === "preview") return "preview";
  return "local";
}

const STRIPE = {
  script: ["https://js.stripe.com", "https://*.js.stripe.com"],
  frame: [
    "https://js.stripe.com",
    "https://*.js.stripe.com",
    "https://hooks.stripe.com",
  ],
  connect: ["https://api.stripe.com", "https://*.stripe.com"],
};
const UPLOADS = ["https://vercel.com", "https://*.blob.vercel-storage.com"];
// Vercel's comment toolbar on previews only (never on the live site).
const VERCEL_LIVE = "https://vercel.live";

export function contentSecurityPolicy(at: Where): string {
  const preview = at === "preview";
  const rules: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      ...(at === "development" ? ["'unsafe-eval'"] : []),
      ...STRIPE.script,
      ...(preview ? [VERCEL_LIVE] : []),
    ],
    "style-src": [
      "'self'",
      "'unsafe-inline'",
      ...(preview ? [VERCEL_LIVE] : []),
    ],
    "img-src": ["'self'", "data:", "blob:", "https:"],
    "media-src": ["'self'", "blob:"],
    "font-src": [
      "'self'",
      ...(preview ? [VERCEL_LIVE, "https://assets.vercel.com"] : []),
    ],
    "connect-src": [
      "'self'",
      ...STRIPE.connect,
      ...UPLOADS,
      ...(preview ? [VERCEL_LIVE, "wss://ws-us3.pusher.com"] : []),
      ...(at === "development" ? ["ws:"] : []),
    ],
    "frame-src": ["'self'", ...STRIPE.frame, ...(preview ? [VERCEL_LIVE] : [])],
    "worker-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  const policy = Object.entries(rules).map(([k, v]) => `${k} ${v.join(" ")}`);
  // Only where the site is on HTTPS: on a computer (http://localhost) it would break every request.
  if (at === "production" || preview) policy.push("upgrade-insecure-requests");
  return policy.join("; ");
}

export function securityHeaders(at: Where): { key: string; value: string }[] {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(at) },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value:
        'camera=(), microphone=(), geolocation=(), payment=(self "https://js.stripe.com")',
    },
    ...(at === "production"
      ? [
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
        ]
      : []),
  ];
}
