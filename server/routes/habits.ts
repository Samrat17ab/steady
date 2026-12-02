import { averageScore, dayScores } from "../../lib/domain/completion";
import { minDate, monthEnd, monthOf, monthStart } from "../../lib/domain/dates";
import { todayList, todayProgress } from "../../lib/domain/targets";
import { checkinInput, habitInput, monthSchema, reorderInput } from "../../lib/schemas";
import { loadHabitData, toHabit, type HabitRow } from "../db";
import type { Ctx } from "../env";
import { ApiError, json, notFound, parse, readJson, uuid } from "../http";
import { habitStats, logCheckin, todayPayload } from "../services";
import type { SessionInfo } from "../session";

type AuthedCtx = Ctx & { session: SessionInfo };

async function ownedHabit(ctx: AuthedCtx, id: string) {
  const row = await ctx.env.DB.prepare("SELECT * FROM habits WHERE id = ? AND user_id = ?").bind(id, ctx.session.user.id).first<HabitRow>();
  if (!row) throw notFound("Habit not found.");
  return row;
}

async function setGoalLinks(ctx: AuthedCtx, habitId: string, goalIds: string[] | undefined) {
  if (!goalIds) return;
  const owned = goalIds.length
    ? (await ctx.env.DB.prepare(`SELECT id FROM goals WHERE user_id = ? AND id IN (${goalIds.map(() => "?").join(",")})`).bind(ctx.session.user.id, ...goalIds).all<{ id: string }>()).results.map((r) => r.id)
    : [];
  await ctx.env.DB.batch([
    ctx.env.DB.prepare("DELETE FROM goal_habits WHERE habit_id = ?").bind(habitId),
    ...owned.map((g) => ctx.env.DB.prepare("INSERT OR IGNORE INTO goal_habits (goal_id, habit_id) VALUES (?, ?)").bind(g, habitId)),
  ]);
}

export async function listHabits(ctx: AuthedCtx) {
  const archived = ctx.url.searchParams.get("archived") === "true";
  const data = await loadHabitData(ctx.env, ctx.session.user);
  const links = await ctx.env.DB.prepare("SELECT gh.goal_id, gh.habit_id FROM goal_habits gh JOIN goals g ON g.id = gh.goal_id WHERE g.user_id = ?")
    .bind(ctx.session.user.id)
    .all<{ goal_id: string; habit_id: string }>();
  const habits = data.habits
    .filter((h) => (archived ? !!h.archivedAt : !h.archivedAt))
    .map((h) => ({
      ...h,
      goalIds: links.results.filter((l) => l.habit_id === h.id).map((l) => l.goal_id),
      hasHistory: data.maps.has(h.id) && data.maps.get(h.id)!.size > 0,
      stats: habitStats(h, data.maps.get(h.id) ?? new Map(), data.today, data.weekStart),
    }));
  return json({ habits, today: data.today });
}

export async function createHabit(ctx: AuthedCtx) {
  const body = parse(habitInput, await readJson(ctx.request));
  const count = await ctx.env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(MAX(sort_order), -1) AS max FROM habits WHERE user_id = ?").bind(ctx.session.user.id).first<{ n: number; max: number }>();
  if ((count?.n ?? 0) >= 100) throw new ApiError(422, "too_many_habits", "You can have up to 100 habits.");
  const id = uuid();
  await ctx.env.DB.prepare(
    "INSERT INTO habits (id, user_id, name, color, rhythm, schedule_days, target_count, minimum_version, start_date, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(id, ctx.session.user.id, body.name, body.color, body.rhythm, JSON.stringify([...new Set(body.scheduleDays)].sort()), body.rhythm === "daily" ? 1 : body.targetCount, body.minimumVersion || null, body.startDate, (count?.max ?? -1) + 1, Date.now())
    .run();
  await setGoalLinks(ctx, id, body.goalIds);
  return json({ habit: toHabit(await ownedHabit(ctx, id)) }, 201);
}

export async function patchHabit(ctx: AuthedCtx) {
  const existing = await ownedHabit(ctx, ctx.params.id);
  const merged = { ...toHabit(existing), ...((await readJson(ctx.request)) as object) };
  const body = parse(habitInput, merged);
  const rhythmChanged = body.rhythm !== existing.rhythm;
  await ctx.env.DB.prepare(
    "UPDATE habits SET name = ?, color = ?, rhythm = ?, schedule_days = ?, target_count = ?, minimum_version = ?, start_date = ?, freeze_reconciled_through = ? WHERE id = ?",
  )
    .bind(body.name, body.color, body.rhythm, JSON.stringify([...new Set(body.scheduleDays)].sort()), body.rhythm === "daily" ? 1 : body.targetCount, body.minimumVersion || null, body.startDate, rhythmChanged ? null : existing.freeze_reconciled_through, existing.id)
    .run();
  if (rhythmChanged && body.rhythm !== "daily") await ctx.env.DB.prepare("DELETE FROM checkins WHERE habit_id = ? AND status = 'frozen'").bind(existing.id).run();
  await setGoalLinks(ctx, existing.id, body.goalIds);
  return json({ habit: toHabit(await ownedHabit(ctx, existing.id)) });
}

export async function deleteHabit(ctx: AuthedCtx) {
  const h = await ownedHabit(ctx, ctx.params.id);
  await ctx.env.DB.prepare("DELETE FROM habits WHERE id = ?").bind(h.id).run();
  return json({ ok: true });
}

export async function archiveHabit(ctx: AuthedCtx) {
  const h = await ownedHabit(ctx, ctx.params.id);
  await ctx.env.DB.prepare("UPDATE habits SET archived_at = ? WHERE id = ?").bind(Date.now(), h.id).run();
  return json({ ok: true });
}

export async function restoreHabit(ctx: AuthedCtx) {
  const h = await ownedHabit(ctx, ctx.params.id);
  await ctx.env.DB.prepare("UPDATE habits SET archived_at = NULL WHERE id = ?").bind(h.id).run();
  return json({ ok: true });
}

/** Reorder one rhythm's habits: the ids keep the same sort-order slots, in the new order. */
export async function reorderHabits(ctx: AuthedCtx) {
  const { ids } = parse(reorderInput, await readJson(ctx.request));
  const rows = await ctx.env.DB.prepare(`SELECT id, sort_order FROM habits WHERE user_id = ? AND id IN (${ids.map(() => "?").join(",")})`)
    .bind(ctx.session.user.id, ...ids)
    .all<{ id: string; sort_order: number }>();
  if (rows.results.length !== ids.length) throw notFound("Habit not found.");
  const slots = rows.results.map((r) => r.sort_order).sort((a, b) => a - b);
  const unique = new Set(slots).size === slots.length ? slots : slots.map((v, i) => v * 1000 + i);
  await ctx.env.DB.batch(ids.map((id, i) => ctx.env.DB.prepare("UPDATE habits SET sort_order = ? WHERE id = ? AND user_id = ?").bind(unique[i], id, ctx.session.user.id)));
  return json({ ok: true });
}

/** One request for the whole Habits screen. */
export async function grid(ctx: AuthedCtx) {
  const view = (ctx.url.searchParams.get("view") ?? "daily") as "daily" | "weekly" | "monthly";
  if (!["daily", "weekly", "monthly"].includes(view)) throw new ApiError(400, "bad_view", "Unknown view.");
  const data = await loadHabitData(ctx.env, ctx.session.user);
  const month = ctx.url.searchParams.get("month") ? parse(monthSchema, ctx.url.searchParams.get("month")) : monthOf(data.today);
  if (month > monthOf(data.today)) throw new ApiError(422, "future_month", "That month hasn't started yet.");
  const from = monthStart(month);
  const to = monthEnd(month);
  const active = data.habits.filter((h) => !h.archivedAt);
  const rows = active
    .filter((h) => h.rhythm === view && h.startDate <= to)
    .map((h) => {
      const statuses = data.maps.get(h.id) ?? new Map();
      const checkins: Record<string, string> = {};
      for (const [d, s] of statuses) checkins[d] = s; // full history: streaks and freezes need it
      return { habit: h, checkins, stats: habitStats(h, statuses, data.today, data.weekStart, from, to) };
    });
  const sparkTo = minDate(to, data.today);
  const spark = sparkTo >= from ? dayScores(active, data.maps, from, sparkTo) : [];
  const isCurrent = month === monthOf(data.today);
  return json({
    view,
    month,
    today: data.today,
    weekStart: data.weekStart,
    rows,
    sparkline: spark,
    average: averageScore(spark.map((p) => p.score)),
    header: isCurrent ? todayProgress(todayList(active, data.maps, data.today, data.weekStart)) : null,
  });
}

export async function putCheckin(ctx: AuthedCtx) {
  const body = parse(checkinInput, await readJson(ctx.request));
  return json(await logCheckin(ctx.env, ctx.session.user, body.habitId, body.date, body.status));
}

export async function getToday(ctx: AuthedCtx) {
  return json(await todayPayload(ctx.env, ctx.session.user));
}
