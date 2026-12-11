import type { NextConfig } from "next";
import { securityHeaders, where } from "./src/lib/security-headers";
import { NOINDEX_PATHS, TOKEN_PATHS } from "./src/lib/seo";
import { isStaging } from "./src/lib/staging";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Each Vercel deployment names itself, so a page from an older deployment does a full load on navigation
  // instead of mixing old and new parts (pages that stop reacting; Bohoka 2026-11-04).
  deploymentId: process.env.VERCEL_DEPLOYMENT_ID,
  partialPrefetching: true,
  // The cake videos are converted with ffmpeg on the server (§9.13; Bohoka 2026-11-26, decision 1A): the binary
  // ships with the functions that use it.
  serverExternalPackages: ["ffmpeg-static"],
  outputFileTracingIncludes: {
    "/api/cake-media/**": [
      "./node_modules/.pnpm/ffmpeg-static@*/node_modules/ffmpeg-static/ffmpeg",
    ],
    "/admin/cakes/**": [
      "./node_modules/.pnpm/ffmpeg-static@*/node_modules/ffmpeg-static/ffmpeg",
    ],
  },
  // §10.14 on every response (the CSP allowing Stripe, no framing); §2 Index = no → noindex; token pages send no
  // referrer (§10.5, CLAUDE.md rule 10) — listed after, so their Referrer-Policy wins.
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders(where()) },
      // The staging site (11.1): no page is ever indexed.
      ...(isStaging()
        ? [
            {
              source: "/:path*",
              headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
            },
          ]
        : []),
      ...NOINDEX_PATHS.map((source) => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      })),
      ...TOKEN_PATHS.map((source) => ({
        source,
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      })),
    ];
  },
};

export default nextConfig;
