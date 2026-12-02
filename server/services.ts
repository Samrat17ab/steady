import { LIMITS } from "../lib/config";
import { computeCorrelations, type CorrelationMode } from "../lib/domain/correlations";
import { addDays, addMonths, monthOf, weekStartOf } from "../lib/domain/dates";
import { canFreeze } from "../lib/domain/freezes";
import { habitStats } from "../lib/domain/stats";
import { heroSeries, leaderboard, rangeBounds, statTiles, topStreaks, type RangeKey } from "../lib/domain/insights";
import { bannerAtRisk } from "../lib/domain/nudges";
import { todayList, todayProgress } from "../lib/domain/targets";
import type { CheckinStatus, MindsetLog } from "../lib/domain/types";
import { loadHabitData, publicUser, weekStartOf as userWeekStart, type HabitData, type UserRow } from "./db";
import type { Env } from "./env";
import { ApiError, notFound, uuid } from "./http";

export { habitStats, type HabitStats } from "../lib/domain/stats";

export async function getHabitOwned(env: Env, userId: string, habitId: string) {
  const row = await env.DB.prepare("SELECT id FROM habits WHERE id = ? AND user_id = ?").bind(habitId, userId).first();
  if (!row) throw notFound("Habit not found.");
}

/** R1, R3, R6 enforcement for every check-in change (REST and MCP). */
export async function logCheckin(env: Env, user: UserRow, habitId: string, date: string, status: CheckinStatus | null) {
  const data = await loadHabitData(env, user);
  const habit = data.habits.find((h) => h.id === habitId);
  if (!habit) throw notFound("Habit not found.");
  if (habit.archivedAt) throw new ApiError(409, "archived", "Restore this habit before checking it in.");
  if (date > data.today) throw new ApiError(422, "future_date", "You can't check in a future day.");
  if (date < habit.startDate) throw new ApiError(422, "before_start", "That day is before this habit started.");
  if (habit.rhythm === "daily" && !habit.scheduleDays.includes(new Date(`${date}T00:00:00Z`).getUTCDay())) {
    throw new ApiError(422, "not_scheduled", "This habit isn't scheduled on that day.");
  }
  const statuses = data.maps.get(habit.id) ?? new Map<string, CheckinStatus>();
  if (status === "minimum" && !habit.minimumVersion) throw new ApiError(422, "no_minimum", "This habit has no minimum version.");
  if (status === "frozen") {
    const check = canFreeze(habit, statuses, date, data.today, data.weekStart, { manual: true });
    if (!check.ok) throw new ApiError(422, "freeze_not_allowed", check.reason);
  }
  const now = Date.now();
  if (status === null) {
    await env.DB.prepare("DELETE FROM checkins WHERE habit_id = ? AND date = ? AND user_id = ?").bind(habitId, date, user.id).run();
    statuses.delete(date);
  } else {
    await env.DB.prepare(
      `INSERT INTO checkins (id, user_id, habit_id, date, status, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'manual', ?, ?)
       ON CONFLICT(habit_id, date) DO UPDATE SET status = excluded.status, source = 'manual', updated_at = excluded.updated_at`,
    )
      .bind(uuid(), user.id, habitId, date, status, now, now)
      .run();
    statuses.set(date, status);
  }
  data.maps.set(habit.id, statuses);
  return { checkin: status ? { habitId, date, status } : null, stats: habitStats(habit, statuses, data.today, data.weekStart) };
}

export interface TaskRow {
  id: string;
  date: string;
  title: string;
  done: number;
  completed_at: number | null;
  sort_order: number;
}
export const toTask = (t: TaskRow) => ({ id: t.id, date: t.date, title: t.title, done: !!t.done, completedAt: t.completed_at, sortOrder: t.sort_order });

export async function tasksBetween(env: Env, userId: string, from: string, to: string) {
  const rows = await env.DB.prepare("SELECT * FROM tasks WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date, sort_order, created_at")
    .bind(userId, from, to)
    .all<TaskRow>();
  return rows.results.map(toTask);
}

export async function addTask(env: Env, userId: string, date: string, title: string) {
  const count = await env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(MAX(sort_order), -1) AS max FROM tasks WHERE user_id = ? AND date = ?")
    .bind(userId, date)
    .first<{ n: number; max: number }>();
  if ((count?.n ?? 0) >= LIMITS.maxTasksPerDay) throw new ApiError(422, "too_many_tasks", "A day can hold up to 30 tasks.");
  const row: TaskRow = { id: uuid(), date, title, done: 0, completed_at: null, sort_order: (count?.max ?? -1) + 1 };
  await env.DB.prepare("INSERT INTO tasks (id, user_id, date, title, done, sort_order, created_at) VALUES (?, ?, ?, ?, 0, ?, ?)")
    .bind(row.id, userId, date, title, row.sort_order, Date.now())
    .run();
  return toTask(row);
}

export async function updateTask(env: Env, userId: string, id: string, patch: { title?: string; done?: boolean; date?: string; sortOrder?: number }) {
  const existing = await env.DB.prepare("SELECT * FROM tasks WHERE id = ? AND user_id = ?").bind(id, userId).first<TaskRow>();
  if (!existing) throw notFound("Task not found.");
  const next = { ...existing };
  if (patch.title !== undefined) next.title = patch.title;
  if (patch.done !== undefined) {
    next.done = patch.done ? 1 : 0;
    next.completed_at = patch.done ? Date.now() : null;
  }
  if (patch.date !== undefined && patch.date !== existing.date) {
    const c = await env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(MAX(sort_order), -1) AS max FROM tasks WHERE user_id = ? AND date = ?")
      .bind(userId, patch.date)
      .first<{ n: number; max: number }>();
    if ((c?.n ?? 0) >= LIMITS.maxTasksPerDay) throw new ApiError(422, "too_many_tasks", "That day already has 30 tasks.");
    next.date = patch.date;
    next.sort_order = patch.sortOrder ?? (c?.max ?? -1) + 1;
  } else if (patch.sortOrder !== undefined) next.sort_order = patch.sortOrder;
  await env.DB.prepare("UPDATE tasks SET title = ?, done = ?, completed_at = ?, date = ?, sort_order = ? WHERE id = ?")
    .bind(next.title, next.done, next.completed_at, next.date, next.sort_order, id)
    .run();
  return toTask(next);
}

export async function mindsetBetween(env: Env, userId: string, from: string, to: string): Promise<MindsetLog[]> {
  const rows = await env.DB.prepare("SELECT date, energy, focus, motivation FROM mindset_logs WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date")
    .bind(userId, from, to)
    .all<MindsetLog>();
  return rows.results;
}

export async function logMindset(env: Env, user: UserRow, today: string, input: { date: string; energy?: number | null; focus?: number | null; motivation?: number | null }) {
  if (input.date > today) throw new ApiError(422, "future_date", "You can't log a future day.");
  const existing = await env.DB.prepare("SELECT energy, focus, motivation FROM mindset_logs WHERE user_id = ? AND date = ?")
    .bind(user.id, input.date)
    .first<{ energy: number | null; focus: number | null; motivation: number | null }>();
  const merged = {
    energy: input.energy !== undefined ? input.energy : existing?.energy ?? null,
    focus: input.focus !== undefined ? input.focus : existing?.focus ?? null,
    motivation: input.motivation !== undefined ? input.motivation : existing?.motivation ?? null,
  };
  if (merged.energy === null && merged.focus === null && merged.motivation === null) {
    await env.DB.prepare("DELETE FROM mindset_logs WHERE user_id = ? AND date = ?").bind(user.id, input.date).run();
  } else {
    await env.DB.prepare(
      `INSERT INTO mindset_logs (id, user_id, date, energy, focus, motivation, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, date) DO UPDATE SET energy = excluded.energy, focus = excluded.focus, motivation = excluded.motivation, updated_at = excluded.updated_at`,
    )
      .bind(uuid(), user.id, input.date, merged.energy, merged.focus, merged.motivation, Date.now())
      .run();
  }
  return { date: input.date, ...merged };
}

export async function todayPayload(env: Env, user: UserRow) {
  const data = await loadHabitData(env, user);
  const { today, weekStart, habits, maps } = data;
  const items = todayList(habits, maps, today, weekStart).map((i) => ({
    habit: i.habit,
    status: i.status,
    checked: i.checked,
    stats: habitStats(i.habit, maps.get(i.habit.id) ?? new Map(), today, weekStart),
  }));
  const lastMonth = addMonths(monthOf(today), -1);
  const [tasks, mindset, reflection] = await Promise.all([
    tasksBetween(env, user.id, today, today),
    mindsetBetween(env, user.id, today, today),
    env.DB.prepare("SELECT id FROM reflections WHERE user_id = ? AND month = ?").bind(user.id, lastMonth).first(),
  ]);
  const atRisk = bannerAtRisk(
    { timezone: user.timezone, nudgeEnabled: !!user.nudge_enabled, nudgeTime: user.nudge_time, nudgeMinStreak: user.nudge_min_streak, lastNudgedDate: user.last_nudged_date },
    habits,
    maps,
    new Date(),
  ).map((r) => {
    const habit = habits.find((h) => h.id === r.habitId)!;
    return { ...r, canFreeze: canFreeze(habit, maps.get(habit.id) ?? new Map(), today, today, weekStart, { manual: true }).ok };
  });
  const day = +today.slice(8, 10);
  return {
    user: publicUser(user),
    today,
    items,
    progress: todayProgress(todayList(habits, maps, today, weekStart)),
    tasks,
    mindset: mindset[0] ?? { date: today, energy: null, focus: null, motivation: null },
    atRisk,
    reflectionPrompt: day <= 3 && !reflection ? lastMonth : null,
    hasHabits: habits.some((h) => !h.archivedAt),
  };
}

export async function insightsOverview(env: Env, user: UserRow, habitId: string | null, range: RangeKey, data?: HabitData) {
  const d = data ?? (await loadHabitData(env, user));
  const series = heroSeries(d.habits, d.maps, habitId, range, d.today, d.weekStart);
  const reflections = await env.DB.prepare("SELECT month FROM reflections WHERE user_id = ?").bind(user.id).all<{ month: string }>();
  return {
    today: d.today,
    range,
    bounds: rangeBounds(range, d.today),
    habitId,
    series,
    tiles: statTiles(d.habits, d.maps, d.today, d.weekStart),
    leaderboard: leaderboard(d.habits, d.maps, range, d.today, d.weekStart),
    streaks: topStreaks(d.habits, d.maps, d.today, d.weekStart),
    habits: d.habits.filter((h) => !h.archivedAt).map((h) => ({ id: h.id, name: h.name, rhythm: h.rhythm, color: h.color })),
    reflections: reflections.results.map((r) => r.month),
  };
}

export async function correlations(env: Env, user: UserRow, mode: CorrelationMode) {
  const d = await loadHabitData(env, user);
  const logs = await mindsetBetween(env, user.id, addDays(d.today, -91), d.today);
  return computeCorrelations(d.habits, d.maps, logs, d.today, mode);
}

export function weekRange(user: UserRow, today: string, weekStartParam?: string | null) {
  const ws = userWeekStart(user);
  const start = weekStartParam ? weekStartOf(weekStartParam, ws) : weekStartOf(today, ws);
  return { start, end: addDays(start, 6) };
}
