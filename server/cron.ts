import { addDays, todayIn } from "../lib/domain/dates";
import { nudgeMessage, selectNudge } from "../lib/domain/nudges";
import { safeEqual } from "./crypto";
import { loadHabitData, type UserRow } from "./db";
import type { Env } from "./env";
import { json } from "./http";
import { sendToUser } from "./push";

const BUDGET_MS = 8_000;

/**
 * POST /api/cron/tick, called every 15 minutes by cron-job.org. Idempotent:
 * reminders are guarded by last_nudged_date and freezes by reconciliation.
 */
export async function runTick(request: Request, env: Env): Promise<Response> {
  const header = request.headers.get("Authorization") ?? "";
  const expected = env.CRON_SECRET ? `Bearer ${env.CRON_SECRET}` : "";
  if (!expected || !safeEqual(header, expected)) return json({ error: { code: "unauthorized", message: "Unauthorized." } }, 401);

  const started = Date.now();
  const now = new Date();
  const result = { reminders: 0, reconciled: 0, demosDeleted: 0, sessionsDeleted: 0, attemptsDeleted: 0, partial: false };
  const overBudget = () => Date.now() - started > BUDGET_MS;

  // 1. Streak-at-risk reminders.
  const candidates = await env.DB.prepare(
    `SELECT u.* FROM users u WHERE u.nudge_enabled = 1 AND u.is_demo = 0 AND u.disabled_at IS NULL
       AND EXISTS (SELECT 1 FROM push_subscriptions p WHERE p.user_id = u.id) LIMIT 500`,
  ).all<UserRow>();
  for (const user of candidates.results) {
    if (overBudget()) {
      result.partial = true;
      break;
    }
    const today = todayIn(user.timezone, now);
    if (user.last_nudged_date === today) continue;
    const data = await loadHabitData(env, user, now);
    const nudge = selectNudge(
      { timezone: user.timezone, nudgeEnabled: true, nudgeTime: user.nudge_time, nudgeMinStreak: user.nudge_min_streak, lastNudgedDate: user.last_nudged_date },
      data.habits,
      data.maps,
      now,
    );
    if (!nudge) continue;
    // Claim the day first so an overlapping tick can't send twice.
    const claim = await env.DB.prepare("UPDATE users SET last_nudged_date = ? WHERE id = ? AND (last_nudged_date IS NULL OR last_nudged_date != ?)").bind(nudge.today, user.id, nudge.today).run();
    if (!claim.meta.changes) continue;
    const msg = nudgeMessage(nudge.habits);
    if (await sendToUser(env, user.id, { ...msg, url: "/steady/today" })) result.reminders++;
  }

  // 2. Auto-freeze reconciliation for users whose local date has moved on.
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

  // 3. Cleanup.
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
