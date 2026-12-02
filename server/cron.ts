import { addDays, todayIn } from "../lib/domain/dates";
import { safeEqual } from "./crypto";
import { loadHabitData, type UserRow } from "./db";
import type { Env } from "./env";
import { json } from "./http";

const BUDGET_MS = 8_000;

/**
 * POST /steady/api/cron/tick, called every 15 minutes by the steady-cron Worker.
 * Idempotent: auto-freezes are guarded by reconciliation, cleanup only deletes expired rows.
 * Steady sends no reminders or notifications of any kind.
 */
export async function runTick(request: Request, env: Env): Promise<Response> {
  const header = request.headers.get("Authorization") ?? "";
  const expected = env.CRON_SECRET ? `Bearer ${env.CRON_SECRET}` : "";
  if (!expected || !safeEqual(header, expected)) return json({ error: { code: "unauthorized", message: "Unauthorized." } }, 401);

  const started = Date.now();
  const now = new Date();
  const result = { reconciled: 0, demosDeleted: 0, sessionsDeleted: 0, attemptsDeleted: 0, partial: false };
  const overBudget = () => Date.now() - started > BUDGET_MS;

  // 1. Auto-freeze reconciliation for users whose local date has moved on.
  const utcTomorrow = addDays(now.toISOString().slice(0, 10), 1);
  const stale = await env.DB.prepare(
    `SELECT * FROM users WHERE auto_freeze = 1 AND disabled_at IS NULL AND (last_reconciled_date IS NULL OR last_reconciled_date < ?)
     ORDER BY last_reconciled_date IS NOT NULL, last_reconciled_date LIMIT 100`,
  )
    .bind(utcTomorrow)
    .all<UserRow>();
  for (const user of stale.results) {
    if (overBudget()) {
      result.partial = true;
      break;
    }
    if (user.last_reconciled_date === todayIn(user.timezone, now)) continue;
    await loadHabitData(env, user, now);
    result.reconciled++;
  }

  // 2. Cleanup.
  const nowMs = Date.now();
  const [demos, sessions, attempts] = await env.DB.batch([
    env.DB.prepare("DELETE FROM users WHERE is_demo = 1 AND demo_expires_at <= ?").bind(nowMs),
    env.DB.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(nowMs),
    env.DB.prepare("DELETE FROM login_attempts WHERE created_at < ?").bind(nowMs - 86_400_000),
    env.DB.prepare("DELETE FROM rate_counters WHERE window_start < ?").bind(nowMs - 3_600_000),
  ]);
  result.demosDeleted = demos.meta.changes ?? 0;
  result.sessionsDeleted = sessions.meta.changes ?? 0;
  result.attemptsDeleted = attempts.meta.changes ?? 0;
  return json({ ok: true, ...result, ms: Date.now() - started });
}
