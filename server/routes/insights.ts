import { buildHeatmap } from "../../lib/domain/heatmap";
import { monthStats, type RangeKey, RANGE_LABELS } from "../../lib/domain/insights";
import { monthEnd, monthOf, monthStart } from "../../lib/domain/dates";
import { monthSchema, reflectionInput } from "../../lib/schemas";
import { loadHabitData, userToday } from "../db";
import type { Ctx } from "../env";
import { ApiError, json, parse, readJson, uuid } from "../http";
import { correlations, insightsOverview, mindsetBetween } from "../services";
import type { SessionInfo } from "../session";

type AuthedCtx = Ctx & { session: SessionInfo };

export async function overview(ctx: AuthedCtx) {
  const range = (ctx.url.searchParams.get("range") ?? "30d") as RangeKey;
  if (!(range in RANGE_LABELS)) throw new ApiError(400, "bad_range", "Unknown range.");
  const habit = ctx.url.searchParams.get("habit") || null;
  return json(await insightsOverview(ctx.env, ctx.session.user, habit, range));
}

export async function getCorrelations(ctx: AuthedCtx) {
  const mode = ctx.url.searchParams.get("mode") === "next" ? "next" : "same";
  return json({ mode, ...(await correlations(ctx.env, ctx.session.user, mode)) });
}

export async function heatmap(ctx: AuthedCtx) {
  const data = await loadHabitData(ctx.env, ctx.session.user);
  const year = Number(ctx.url.searchParams.get("year") ?? data.today.slice(0, 4));
  if (!Number.isInteger(year) || year < 2000 || year > Number(data.today.slice(0, 4))) throw new ApiError(422, "bad_year", "Choose a valid year.");
  const habitId = ctx.url.searchParams.get("habit") || null;
  if (habitId && !data.habits.some((h) => h.id === habitId && h.rhythm === "daily")) throw new ApiError(404, "not_found", "Habit not found.");
  const firstYear = data.habits.reduce((m, h) => Math.min(m, Number(h.startDate.slice(0, 4))), Number(data.today.slice(0, 4)));
  return json({
    heatmap: buildHeatmap(data.habits, data.maps, year, data.today, data.weekStart, habitId),
    years: Array.from({ length: Number(data.today.slice(0, 4)) - firstYear + 1 }, (_, i) => firstYear + i).reverse(),
    habits: data.habits.filter((h) => !h.archivedAt && h.rhythm === "daily").map((h) => ({ id: h.id, name: h.name })),
    weekStart: data.weekStart,
  });
}

async function statsForMonth(ctx: AuthedCtx, month: string) {
  const data = await loadHabitData(ctx.env, ctx.session.user);
  const from = monthStart(month);
  const to = monthEnd(month);
  const [tasks, mindset] = await Promise.all([
    ctx.env.DB.prepare("SELECT COUNT(*) AS total, COALESCE(SUM(done), 0) AS done FROM tasks WHERE user_id = ? AND date BETWEEN ? AND ?").bind(ctx.session.user.id, from, to).first<{ total: number; done: number }>(),
    mindsetBetween(ctx.env, ctx.session.user.id, from, to),
  ]);
  return monthStats(data.habits, data.maps, month, data.today, data.weekStart, { done: tasks?.done ?? 0, total: tasks?.total ?? 0 }, mindset);
}

export async function listReflections(ctx: AuthedCtx) {
  const rows = await ctx.env.DB.prepare("SELECT month, updated_at FROM reflections WHERE user_id = ? ORDER BY month DESC").bind(ctx.session.user.id).all<{ month: string; updated_at: number }>();
  return json({ reflections: rows.results.map((r) => ({ month: r.month, updatedAt: r.updated_at })) });
}

function checkMonth(ctx: AuthedCtx) {
  const month = parse(monthSchema, ctx.params.month);
  if (month > monthOf(userToday(ctx.session.user))) throw new ApiError(422, "future_month", "Only the current and past months can be opened.");
  return month;
}

export async function getReflection(ctx: AuthedCtx) {
  const month = checkMonth(ctx);
  const row = await ctx.env.DB.prepare("SELECT went_well, slipped, change, notes, updated_at FROM reflections WHERE user_id = ? AND month = ?")
    .bind(ctx.session.user.id, month)
    .first<{ went_well: string; slipped: string; change: string; notes: string; updated_at: number }>();
  return json({
    month,
    stats: await statsForMonth(ctx, month),
    reflection: row ? { wentWell: row.went_well, slipped: row.slipped, change: row.change, notes: row.notes, updatedAt: row.updated_at } : null,
  });
}

export async function putReflection(ctx: AuthedCtx) {
  const month = checkMonth(ctx);
  const body = parse(reflectionInput, await readJson(ctx.request));
  const stats = await statsForMonth(ctx, month);
  const now = Date.now();
  await ctx.env.DB.prepare(
    `INSERT INTO reflections (id, user_id, month, went_well, slipped, change, notes, stats_snapshot, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, month) DO UPDATE SET went_well = excluded.went_well, slipped = excluded.slipped, change = excluded.change, notes = excluded.notes, stats_snapshot = excluded.stats_snapshot, updated_at = excluded.updated_at`,
  )
    .bind(uuid(), ctx.session.user.id, month, body.wentWell, body.slipped, body.change, body.notes, JSON.stringify(stats), now)
    .run();
  return json({ ok: true, updatedAt: now });
}
