import { LIMITS } from "../../lib/config";
import { isValidTimezone, todayIn } from "../../lib/domain/dates";
import { generateDemoData, seedFromString } from "../../lib/demo/seed";
import { randomToken } from "../crypto";
import { bulkInsert, demoEnabled } from "../db";
import type { Ctx, Env } from "../env";
import { ApiError, json, readJson, uuid } from "../http";
import { clientIp } from "../rate-limit";
import { createSession } from "../session";
import { createUser } from "./auth";

const ALNUM = "abcdefghijklmnopqrstuvwxyz0123456789";

/** Insert a full demo (or local seed) account's data for userId. */
export async function insertSeed(env: Env, userId: string, timezone: string, seedKey: string) {
  const today = todayIn(timezone);
  const data = generateDemoData(today, seedFromString(seedKey), uuid);
  const now = Date.now();
  const statements = [
    ...bulkInsert(env, "habits", ["id", "user_id", "name", "color", "rhythm", "schedule_days", "target_count", "minimum_version", "start_date", "sort_order", "created_at"],
      data.habits.map((h) => [h.id, userId, h.name, h.color, h.rhythm, JSON.stringify(h.scheduleDays), h.targetCount, h.minimumVersion, h.startDate, h.sortOrder, now])),
    ...bulkInsert(env, "checkins", ["id", "user_id", "habit_id", "date", "status", "source", "created_at", "updated_at"],
      data.checkins.map((c) => [uuid(), userId, c.habitId, c.date, c.status, "manual", now, now]), "INSERT OR IGNORE"),
    ...bulkInsert(env, "tasks", ["id", "user_id", "date", "title", "done", "completed_at", "sort_order", "created_at"],
      data.tasks.map((t) => [t.id, userId, t.date, t.title, t.done ? 1 : 0, t.done ? now : null, t.sortOrder, now])),
    ...bulkInsert(env, "mindset_logs", ["id", "user_id", "date", "energy", "focus", "motivation", "updated_at"],
      data.mindset.map((m) => [uuid(), userId, m.date, m.energy, m.focus, m.motivation, now])),
    ...bulkInsert(env, "goals", ["id", "user_id", "area", "title", "why", "deadline", "status", "manual_progress", "sort_order", "completed_at", "created_at"],
      data.goals.map((g) => [g.id, userId, g.area, g.title, g.why, g.deadline, g.status, g.manualProgress, g.sortOrder, g.status === "completed" ? now : null, now])),
    ...bulkInsert(env, "goal_steps", ["id", "user_id", "goal_id", "title", "done", "sort_order"], data.steps.map((s) => [s.id, userId, s.goalId, s.title, s.done ? 1 : 0, s.sortOrder])),
    ...bulkInsert(env, "goal_habits", ["goal_id", "habit_id"], data.goalHabits.map((g) => [g.goalId, g.habitId])),
    env.DB.prepare("INSERT INTO reflections (id, user_id, month, went_well, slipped, change, notes, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(
      uuid(), userId, data.reflection.month, data.reflection.wentWell, data.reflection.slipped, data.reflection.change, data.reflection.notes, now,
    ),
  ];
  for (let i = 0; i < statements.length; i += 50) await env.DB.batch(statements.slice(i, i + 50));
}

export async function createDemo(ctx: Ctx) {
  if (!(await demoEnabled(ctx.env))) throw new ApiError(403, "demo_disabled", "The demo is turned off.");
  const now = Date.now();
  const ip = clientIp(ctx.request);
  const [live, recent] = await ctx.env.DB.batch([
    ctx.env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE is_demo = 1 AND demo_expires_at > ?").bind(now),
    ctx.env.DB.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE key = ? AND created_at > ?").bind(`demo:${ip}`, now - 3_600_000),
  ]);
  const busy = new ApiError(429, "demo_busy", "The demo is busy, try again in a few minutes.");
  if (((live.results[0] as { n: number }).n ?? 0) >= LIMITS.maxLiveDemos) throw busy;
  if (((recent.results[0] as { n: number }).n ?? 0) >= LIMITS.demosPerIpPerHour) throw busy;

  const body = (await readJson(ctx.request)) as { timezone?: unknown };
  const timezone = typeof body.timezone === "string" && isValidTimezone(body.timezone) ? body.timezone : "UTC";
  const suffix = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => ALNUM[b % ALNUM.length]).join("");
  const created = await createUser(ctx, { username: `demo_${suffix}`, password: randomToken(24), displayName: "Alex", timezone }, { isDemo: true, skipRules: true });
  await ctx.env.DB.batch([
    ctx.env.DB.prepare("UPDATE users SET onboarded_at = ? WHERE id = ?").bind(now, created.id),
    ctx.env.DB.prepare("INSERT INTO login_attempts (id, key, success, created_at) VALUES (?, ?, 1, ?)").bind(uuid(), `demo:${ip}`, now),
  ]);
  await insertSeed(ctx.env, created.id, timezone, created.username);
  const cookie = await createSession(ctx.env, ctx.request, created.id, true);
  return json({ ok: true, username: created.username }, 201, { "Set-Cookie": cookie });
}
