# Steady

Live at **https://samratlamsal24.com.np/steady**. One calm dashboard for your habits, tasks and goals. Steady forgives missed days with weekly streak freezes and "minimum version" check-ins, and shows which habits actually change your energy, focus and motivation.

![The Habits grid: a month of daily habits with blue check dots, a daily score line and streak stats](public/screenshot-habits.webp)

- **Today**: everything due today, a progress ring, today's tasks, a 1–10 mindset check-in, and a gentle streak-at-risk banner.
- **Habits**: daily, weekly and monthly views. The daily view is a month grid of check dots with a daily score sparkline, % and current/best streaks. Click, right-click, long-press or use the keyboard.
- **Tasks**: a week of day cards with rings, drag and drop, move, copy yesterday's list, and a mindset chart.
- **Goals**: ten life areas, a balance radar, goals with steps, deadlines and linked habits.
- **Insights**: a scrubbable trend chart, stat tiles, a leaderboard, top streaks, "what moves your mindset" correlations, a year heatmap with a share image, and monthly reflections.
- **Extras**: installable PWA, Web Push reminders, a demo mode, JSON/CSV export, and an MCP endpoint for AI assistants.

## Stack

Matches the owner's portfolio: **Next.js 16 (static export) + TypeScript + Tailwind v4 + Motion**, served by **Cloudflare Pages**, with **Pages Functions** for the API and **Cloudflare D1** (SQLite) for data. Also: Radix primitives, lucide icons, Recharts, dnd-kit, TanStack Query and Zod. Tests use Vitest and Playwright with axe. See [DECISIONS.md](DECISIONS.md) for how this maps onto the original Vercel + Postgres brief.

```
app/                 pages (static export)       functions/          Pages Functions entry points
  (app)/…            signed-in screens             _middleware.ts    auth redirects + security headers
  login, signup, …   public pages                  api/v1/[[path]]   JSON API → server/router.ts
components/          UI by feature                 api/cron/tick     scheduler (cron-job.org)
lib/domain/          pure business rules (R1–R11)  api/mcp           AI assistant endpoint
lib/demo/seed.ts     deterministic demo data       api/share/heatmap share PNG
server/              API handlers, auth, D1        api/admin/[[path]] portfolio admin API
migrations/          D1 schema                   tests/unit, tests/e2e
```

All date, completion, streak, freeze, nudge and correlation logic lives in `lib/domain/` as pure functions. The API, the MCP tools and the UI all call those functions; none of them re-implements a rule.

## The rules in short

- Days are local calendar dates in the user's timezone. Check-ins can't be in the future or before a habit's start date. Past days can always be backfilled.
- **done** = 1 credit, **minimum** = 0.5 credit (both count toward streaks and period targets), **frozen** excludes the day and bridges the streak.
- Today isn't counted against you until you check it in. Weekly and monthly habits score per period.
- One freeze per daily habit per week, only when the streak before the missed day is 2 or more. Auto-freeze applies it for you, at most once a week.
- A reminder is sent at most once per local day, after your chosen time, only when a streak at or above your minimum is still unchecked.

## Local development

```bash
npm install
node scripts/generate-secrets.mjs > .dev.vars      # then add: VAPID_SUBJECT=mailto:you@example.com
npm run db:migrate:local
npm run preview                                    # builds and serves on http://localhost:8788
npm run seed:local                                 # optional: an account full of sample data
```

`npm run dev` runs the Next.js dev server for UI work, but the API only exists under `wrangler pages dev` (`npm run preview`).

Checks: `npm run typecheck`, `npm run lint`, `npm test` (unit), `npm run build && npm run test:e2e` (end-to-end + accessibility, against a fresh local D1).

## Environment

Set these as **encrypted variables** on the Cloudflare Pages project (and in `.dev.vars` locally). See [.dev.vars.example](.dev.vars.example).

| Variable | Purpose |
|---|---|
| `APP_URL` | `https://samratlamsal24.com.np` (in `wrangler.toml`). Used for origin checks, the canonical redirect and the share-image footer. |
| `PROXY_SECRET` | Shared with the portfolio gateway (`STEADY_PROXY_SECRET`). Requests without it are redirected to the canonical URL. |
| `PORTFOLIO_URL` | Back-to-portfolio link (set in `wrangler.toml`). |
| `SIGNUP_MODE` | `open` or `closed`. Default for the admin-panel switch (`wrangler.toml`). |
| `DEMO_ENABLED` | `true` or `false`. Default for the admin-panel switch (`wrangler.toml`). |
| `CRON_SECRET` | Bearer secret for `POST /api/cron/tick`. 32+ random characters. |
| `ADMIN_API_TOKEN` | Shared secret the portfolio admin panel uses for `/api/admin/*`. 32+ characters. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Web Push keys (`node scripts/generate-secrets.mjs`). |
| `VAPID_SUBJECT` | `mailto:` address for Web Push. Never shown in the UI. |

App name, default week start, default reminder time and the accent colour are constants in `lib/config.ts`.

## How it is served

The app is built with Next.js `basePath: "/steady"` and deployed as its own Pages project (`steady-habits`). The portfolio (`samrat-lamsal-portfolio`) owns the domain; its Pages Function `functions/steady/[[path]].ts` forwards `samratlamsal24.com.np/steady/*` to this project, adding `X-Steady-Proxy` (shared secret `PROXY_SECRET`) and the visitor IP. This app's middleware sends any request without that header to `https://samratlamsal24.com.np/steady`, so the `pages.dev` address is never used directly. The session cookie is scoped to `Path=/steady`.

## Deploy (Cloudflare, free tier)

1. **Database**: `npx wrangler login`, then `npx wrangler d1 create steady-db`. Paste the printed `database_id` into `wrangler.toml`.
2. **Migrate**: `npm run db:migrate:remote`. It's safe to run again on every deploy; applied migrations are skipped.
3. **Pages project**: push this repo to GitHub. In Cloudflare → Workers & Pages → Create → Pages → connect the repo. Build command `npm run build`, output directory `out`. Or run `npx wrangler pages deploy out` from your machine.
4. **Secrets**: add the variables above (Settings → Variables and secrets, encrypted). Generate them with `node scripts/generate-secrets.mjs`.
5. **Gateway**: set `PROXY_SECRET` here and the same value as `STEADY_PROXY_SECRET` on the portfolio project, plus `STEADY_ORIGIN` (this project's `pages.dev` URL) in the portfolio's `wrangler.toml`.
6. **Owner account**: in the portfolio admin panel, open Habit tracker → Create an account. Or run `APP_URL=… ADMIN_API_TOKEN=… OWNER_USERNAME=… OWNER_PASSWORD=… npm run create-owner`, save the recovery key, then remove `OWNER_PASSWORD` from your shell.
7. **Scheduler**: on cron-job.org (or a Cloudflare Worker cron trigger) run every 15 minutes: `POST https://samratlamsal24.com.np/steady/api/cron/tick` with header `Authorization: Bearer <CRON_SECRET>`. Check that its log shows 200.
8. **Portfolio**: set the portfolio's `HABITS_ADMIN_TOKEN` secret to the same value as `ADMIN_API_TOKEN` and deploy the portfolio. In its admin panel, open Habit tracker → Add Steady to Projects, then publish.
9. **Smoke test**: sign up, try the demo, check in a habit, send a test notification, download a share image, and confirm the cron log.

## AI assistant (MCP)

Settings → AI assistant → Create token, then point any MCP client at `https://samratlamsal24.com.np/steady/api/mcp` with `Authorization: Bearer <token>`. The endpoint uses stateless Streamable HTTP and allows 60 calls a minute per token. Tools: `get_today`, `list_habits`, `get_habit_stats`, `log_habit`, `list_tasks`, `add_task`, `set_task_done`, `log_mindset`, `get_insights_summary`, `get_mindset_correlations`.

## Privacy

No email, no analytics, no third-party scripts. Passwords and recovery keys are stored only as PBKDF2 hashes, and sessions and tokens as SHA-256 hashes. Users can export or delete everything from Settings.
