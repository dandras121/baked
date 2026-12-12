# Baked by Linda — website and admin

The Next.js app for [bakedbylinda.co.uk](https://bakedbylinda.co.uk). The behaviour is specified in `docs/`; the build order is `docs/BUILD-PLAN.md`; progress is `docs/PROGRESS.md`.

> The `main` branch still serves the live “Coming soon” page through GitHub Pages (`index.html`, `backgrnd.jpg`, `CNAME`). The app is built on phase branches (`phase-00-foundations`, …) and replaces it only at launch.

## Requirements

- Node.js 22 or newer
- pnpm 10 (`corepack enable` installs the version pinned in `package.json`)

## Run it

```sh
pnpm install
cp .env.example .env.local   # fill in values as later slices add them
scripts/dev-db.sh            # local Postgres 16: creates bbl_dev and bbl_test (or point DATABASE_URL at your own)
pnpm db:reset                # migrate and seed
pnpm dev                     # http://localhost:3000
```

Developer pages are listed at `/dev`.

## Commands

| Command                             | What it does                                                                                                         |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                          | Start the app in development mode                                                                                    |
| `pnpm build` / `pnpm start`         | Production build / serve it                                                                                          |
| `pnpm test`                         | Unit and integration tests (Vitest)                                                                                  |
| `pnpm e2e`                          | End-to-end tests with axe at 402 × 902, 1024 × 1366, 1280 × 800 (Playwright; builds and starts the app on port 3100) |
| `pnpm lint`                         | ESLint                                                                                                               |
| `pnpm typecheck`                    | TypeScript, strict                                                                                                   |
| `pnpm format` / `pnpm format:check` | Prettier                                                                                                             |
| `pnpm check`                        | lint + format check + typecheck + unit tests                                                                         |

The first time you run `pnpm e2e` on a new machine, install the browser: `pnpm exec playwright install chromium`.

## Previews and CI

- Every push to a branch other than `main` runs CI (`.github/workflows/ci.yml`): lint, format, typecheck, unit tests and end-to-end tests.
- Vercel builds a preview of every branch push; the preview link appears on the commit in GitHub.

## Staging (slice 11.1)

Staging is a second Vercel project with its own London database, built exactly like the live site
(`VERCEL_ENV=production`, so the jobs run) and marked with `BBL_STAGING=1`. Owner decisions 2026-12-11: Vercel in
London with Neon in London, both in Linda's accounts (1A); Vercel Cron calls the tick (2A, needs Vercel Pro); the
built-in Vercel and Neon alerts (3A), sent to Bohoka (4A); the address `staging.<Linda's domain>` (5A).

What `BBL_STAGING=1` changes (`src/lib/staging.ts`):

- `robots.txt` closes everything and every response says `X-Robots-Tag: noindex, nofollow`;
- e-mail goes through Postmark only to the addresses in `BBL_MAIL_ONLY_TO`; everything else stays in the outbox;
- the sample catalogue, gallery, enquiries, complaints and reviews are added at deploy, as on previews;
- `/dev` (outbox, jobs) opens for a signed-in admin, and is a 404 for everyone else;
- Stripe takes test keys only (as everywhere until launch: `src/lib/payments.ts`).

Setting it up (done by the account owner; secrets never go into git, chat or reports):

1. **Neon** (Linda's account, Free plan: Bohoka 2026-12-12, 2B): a new project `baked-staging` in
   **AWS London (eu-west-2)**. Free means a 6-hour restore window, 1 GB and 100 compute hours a month; the database
   sleeps after 5 idle minutes, so staging sets `BBL_TICK_EVERY=15` (awake all month it would stop after about 17
   days). Copy the pooled connection string.
2. **Vercel** (Linda's team `baked-by-linda`, moved from Hobby to Pro: Bohoka 2026-12-12, 1A; the existing project
   stays for the previews and becomes the live site at launch): Add New → Project → import `dandras121/baked`, name `baked-staging`.
   Settings → Git → Production Branch: the branch Bohoka names (now `phase-11-launch`; `main` after launch).
3. **Environment variables** (Production, this project only):
   `DATABASE_URL` (the Neon string), `BBL_STAGING=1`, `SITE_URL=https://staging.<domain>`, `CRON_SECRET` and
   `RATE_LIMIT_SALT` (two long random strings), `ADMIN_OWNER_EMAIL`, `ADMIN_OWNER_NAME`, the Stripe **test** keys
   and a webhook secret for a test-mode endpoint `https://staging.<domain>/api/stripe/webhook`
   (`payment_intent.succeeded`, `payment_intent.payment_failed`), `BBL_MAIL_ONLY_TO` (Bohoka's and Linda's
   addresses), `BBL_TICK_EVERY=15`. Storage → connect a new Blob store. Postmark (`POSTMARK_SERVER_TOKEN`, `BBL_MAIL_LIVE=1`) is optional
   here; without it every e-mail stays in `/dev/mail`.
4. **Domain**: Settings → Domains → `staging.<domain>` (a CNAME record at the domain's DNS). Without the domain yet,
   the project's own `*.vercel.app` address works the same.
5. **Jobs**: once the team is on Pro, add to `vercel.json`
   `"crons": [{ "path": "/api/jobs/tick", "schedule": "* * * * *" }]` (slice 11.1b). It runs on the production
   deployment only. On a Hobby team every deployment with a per-minute cron fails at once (seen 2026-12-11), so it
   is not in the file before then. Check Settings → Cron Jobs, and `/dev/jobs` when signed in.
6. **Alerts to Bohoka**: invite him to the Vercel team and the Neon organization. Vercel: Notifications → e-mail on
   failed deployments; Observability → Alerts → error anomaly with e-mail (the tick answers 500 when a job fails).
   (Neon Free sends no alerts; a stopped database shows as failing ticks in Vercel.)
7. **Check**: `https://staging.<domain>/robots.txt` says `Disallow: /`; sign in to `/admin`; `/dev/jobs` shows the
   jobs running. Locally the same checks run against a staging build:
   `VERCEL_ENV=production BBL_STAGING=1 pnpm build && VERCEL_ENV=production BBL_STAGING=1 pnpm start -p 3123`, then
   `STAGING_E2E=1 PORT=3123 npx playwright test e2e/staging.spec.ts`.
