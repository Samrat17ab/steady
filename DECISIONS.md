# Decisions

Where this build differs from the master prompt, or where the prompt was silent, the choice and the reason are recorded here.

## Stack: Cloudflare instead of Vercel + Neon

The owner asked for the tracker to use the same stack as their portfolio (`samratlamsal24.com.np`), which runs on Cloudflare Pages. So:

| Prompt | Here | Why |
|---|---|---|
| Vercel Hobby | Cloudflare Pages (free) | Same platform as the portfolio. |
| Next.js route handlers `/api/v1/*` | Pages Functions in `functions/`, one router in `server/router.ts` | The portfolio uses Next.js `output: "export"` + Pages Functions; a static export can't run route handlers. |
| `middleware.ts` / `proxy.ts` | `functions/_middleware.ts` | Static export has no Next.js middleware. It redirects signed-out visitors to `/login?next=…` and adds security headers. |
| Neon Postgres + Drizzle | Cloudflare D1 (SQLite), raw SQL, migrations in `migrations/` | Matches the portfolio, which queries D1 with raw SQL. Dates are `TEXT 'YYYY-MM-DD'`, booleans `0/1`, `jsonb`/`smallint[]` are JSON text. |
| Postgres transactions | D1 `batch()` (atomic) | D1 has no interactive transactions. `reconcileFreezes` is pure: it computes the dates, then one batch writes them with `INSERT OR IGNORE`, so it stays idempotent. |
| argon2id / bcrypt | PBKDF2-SHA256, 100,000 iterations, 16-byte salt (WebCrypto) | Native argon2 can't run on Workers, bcryptjs is slow on the CPU budget, and 100,000 is the most PBKDF2 iterations Workers allow. Used for passwords and recovery keys. |
| `next/og` | `workers-og` (satori + resvg WASM), fed a plain element tree | `next/og` doesn't run in a static export. The Space Grotesk font is served from `/public/fonts`, so nothing is fetched from Google at runtime. |
| `/goals/[id]`, `/reflection/[month]` | `/goals/view?id=…`, `/reflection?month=…` | Dynamic per-user segments can't be pre-rendered in a static export; this is the same pattern the portfolio uses for `/work/view`. |
| pnpm | npm | The portfolio uses npm and `package-lock.json`. |
| `.env.example` | `.dev.vars.example` | Wrangler reads local secrets from `.dev.vars`. Production secrets are encrypted variables on the Pages project. |
| `src/` folder | `app/`, `components/`, `lib/`, `server/`, `functions/` at the root | Same layout as the portfolio. Pure business rules live in `lib/domain/` (the prompt's `src/lib/domain/`). |
| e2e with a Postgres service container | e2e against `wrangler pages dev` with a fresh local D1 | Production is D1, so tests use the same engine locally. |

## Security headers

Next.js static export emits inline bootstrap scripts and can't attach per-request nonces, so `script-src` includes `'unsafe-inline'`. Everything else follows the prompt (`default-src 'self'`, `connect-src 'self'`, `frame-ancestors 'none'`, HSTS, nosniff, Referrer-Policy, Permissions-Policy). Headers are set by the middleware for function routes and by `public/_headers` for static files.

## Accounts

- **Owner account:** created from the portfolio admin panel (Habits tab → Create account), which works even when sign-ups are closed. `npm run create-owner` does the same against a deployed app.
- **Sign-up mode and demo switch:** env vars `SIGNUP_MODE` / `DEMO_ENABLED` are the defaults, and the portfolio admin panel can override them at runtime (stored in `app_settings`), so no redeploy is needed.
- **Password strength:** the form enforces zxcvbn score ≥ 2 (dictionary loaded lazily in the browser). The server repeats the rules that don't need the 1.5 MB dictionary (length, no username, common-password list, minimum variety), because the dictionary is too big for a Worker bundle.
- **Disabled users:** the admin panel can disable an account (signs it out, blocks login). The prompt has no such state; it's useful for an admin.

## Product details where the prompt was silent

- **Day score today:** today counts toward the sparkline and day scores from the first check-in onward, matching how completion % treats today.
- **Demo display name:** "Alex". Demo users skip onboarding.
- **Week labels in the weekly view** are clipped to the month (e.g. `W1 · 1–5 Dec`), as in the prompt's example.
- **Rhythm change** clears freeze check-ins (freezes exist only for daily habits) and resets the reconcile marker; other check-ins stay.
- **Reorder** within one rhythm view keeps the habits' existing sort slots, so other rhythms' order is untouched.
- **Weekly target count** uses check-ins on any day in the week; a weekly habit can hold at most one check-in per day.
- **Habits screen route:** `/habits` (the landing page is `/`).
- **Scheduler:** a small Cloudflare Worker (`cron-worker/`, cron `*/15 * * * *`) calls `POST /steady/api/cron/tick` instead of cron-job.org, so everything stays on one Cloudflare account.

## Portfolio integration

- The app is deployed as its **own Cloudflare Pages project** (`steady-habits`) but is served only at **`samratlamsal24.com.np/steady`**, as the owner asked. Next.js `basePath: "/steady"`; the portfolio's gateway function proxies `/steady/*` with a shared secret header, and this app redirects any request without it to the canonical URL. The session cookie is `Path=/steady`, so it never reaches the rest of the portfolio, and the gateway forwards only Steady's cookie. Rate limits use the visitor IP the gateway forwards (`X-Steady-Client-IP`).
- The portfolio's project card gained an optional `href`: when set, the card opens it directly (Steady → `/steady`) instead of the case-study page.
- The portfolio's project cards have no cover images, so the card matches the existing ones (title, kicker, summary, links) instead of adding a screenshot. The landing page here uses the real screenshot.
- Admin: the portfolio admin panel gets a **Habits** tab. Its Pages Function (`functions/api/habits-admin/[[path]].ts`) checks the portfolio owner's existing admin session, then calls this app's `/api/admin/*` with a shared bearer secret (`ADMIN_API_TOKEN`) server-to-server. The secret never reaches a browser.

## No reminders

The owner chose to have **no reminders of any kind** (no Web Push, no email), to avoid running a mail sender. The streak-at-risk rule (8D) survives only as the in-app banner on Today. The push endpoints, Settings section, onboarding step and service-worker push handlers were removed; the service worker remains only so the app can be installed, and it unsubscribes any push subscription left from earlier versions. The scheduler still runs every 15 minutes for auto-freezes and cleanup.

## Brand

The logo is the owner's "stacked stones" STEADY wordmark (Poppins Bold capitals with four balanced stones in place of the "A"). Adapted to the dark theme: letters in the text colour (#F2F4F8) and stones in the single accent blue (#3D8BFD). The stone geometry lives once in `components/brand/stones.ts` and is reused by the React logo (`components/brand/logo.tsx`), the share image and `scripts/make-icons.mjs`. The stones alone are the app icon, favicon and header mark. Poppins is used only for the logo; the UI keeps Space Grotesk and Inter.
