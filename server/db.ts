import { reconcileFreezes } from "../lib/domain/freezes";
import { todayIn } from "../lib/domain/dates";
import { statusMapsByHabit, type Checkin, type CheckinStatus, type Habit, type StatusMap, type WeekStart } from "../lib/domain/types";
import type { Env } from "./env";
import { uuid } from "./http";

export interface UserRow {
  id: string;
  username: string;
  display_name: string | null;
  password_hash: string;
  recovery_key_hash: string | null;
  timezone: string;
  week_start: number;
  auto_freeze: number;
  nudge_enabled: number;
  nudge_time: string;
  nudge_min_streak: number;
  last_nudged_date: string | null;
  last_reconciled_date: string | null;
  onboarded_at: number | null;
  is_demo: number;
  demo_expires_at: number | null;
  disabled_at: number | null;
  created_at: number;
}

export interface HabitRow {
  id: string;
  user_id: string;
  name: string;
  color: string;
  rhythm: Habit["rhythm"];
  schedule_days: string;
  target_count: number;
  minimum_version: string | null;
  start_date: string;
  sort_order: number;
  archived_at: number | null;
  freeze_reconciled_through: string | null;
  created_at: number;
}

export function toHabit(r: HabitRow): Habit {
  let days: number[] = [0, 1, 2, 3, 4, 5, 6];
  try {
    days = JSON.parse(r.schedule_days);
  } catch {
    /* keep default */
  }
  return {
    id: r.id,
    name: r.name,
    color: r.color,
    rhythm: r.rhythm,
    scheduleDays: days,
    targetCount: r.target_count,
    minimumVersion: r.minimum_version,
    startDate: r.start_date,
    sortOrder: r.sort_order,
    archivedAt: r.archived_at ? new Date(r.archived_at).toISOString() : null,
    freezeReconciledThrough: r.freeze_reconciled_through,
  };
}

export const weekStartOf = (u: UserRow) => (u.week_start === 1 ? 1 : 0) as WeekStart;
export const userToday = (u: UserRow, now = new Date()) => todayIn(u.timezone, now);

export function publicUser(u: UserRow) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.display_name,
    timezone: u.timezone,
    weekStart: weekStartOf(u),
    autoFreeze: !!u.auto_freeze,
    nudgeEnabled: !!u.nudge_enabled,
    nudgeTime: u.nudge_time,
    nudgeMinStreak: u.nudge_min_streak,
    onboarded: !!u.onboarded_at,
    isDemo: !!u.is_demo,
    demoExpiresAt: u.demo_expires_at,
    createdAt: u.created_at,
  };
}

export interface HabitData {
  habits: Habit[];
  maps: Map<string, StatusMap>;
  checkins: Checkin[];
  today: string;
  weekStart: WeekStart;
}

/**
 * Load every habit and check-in for a user (the data is small) and lazily run
 * auto-freeze reconciliation first, so stats always reflect R6.
 */
export async function loadHabitData(env: Env, user: UserRow, now = new Date()): Promise<HabitData> {
  const today = userToday(user, now);
  const weekStart = weekStartOf(user);
  const [habitRows, checkinRows] = await env.DB.batch([
    env.DB.prepare("SELECT * FROM habits WHERE user_id = ? ORDER BY sort_order, created_at").bind(user.id),
    env.DB.prepare("SELECT habit_id, date, status, source FROM checkins WHERE user_id = ?").bind(user.id),
  ]);
  const habits = (habitRows.results as unknown as HabitRow[]).map(toHabit);
  const checkins: Checkin[] = (checkinRows.results as { habit_id: string; date: string; status: CheckinStatus; source: Checkin["source"] }[]).map((c) => ({
    habitId: c.habit_id,
    date: c.date,
    status: c.status,
    source: c.source,
  }));
  const maps = statusMapsByHabit(checkins);
  if (user.auto_freeze) await reconcileAll(env, user, habits, maps, checkins, today, weekStart);
  return { habits, maps, checkins, today, weekStart };
}

export async function reconcileAll(
  env: Env,
  user: UserRow,
  habits: Habit[],
  maps: Map<string, StatusMap>,
  checkins: Checkin[],
  today: string,
  weekStart: WeekStart,
) {
  const statements: D1PreparedStatement[] = [];
  const now = Date.now();
  for (const habit of habits) {
    if (habit.rhythm !== "daily" || habit.archivedAt) continue;
    if (habit.freezeReconciledThrough && habit.freezeReconciledThrough >= prevDay(today)) continue;
    const statuses = maps.get(habit.id) ?? new Map<string, CheckinStatus>();
    const { freeze, reconciledThrough } = reconcileFreezes(habit, statuses, today, weekStart);
    if (reconciledThrough === habit.freezeReconciledThrough && !freeze.length) continue;
    for (const date of freeze) {
      statements.push(
        env.DB.prepare(
          "INSERT OR IGNORE INTO checkins (id, user_id, habit_id, date, status, source, created_at, updated_at) VALUES (?, ?, ?, ?, 'frozen', 'auto_freeze', ?, ?)",
        ).bind(uuid(), user.id, habit.id, date, now, now),
      );
      statuses.set(date, "frozen");
      checkins.push({ habitId: habit.id, date, status: "frozen", source: "auto_freeze" });
    }
    maps.set(habit.id, statuses);
    statements.push(env.DB.prepare("UPDATE habits SET freeze_reconciled_through = ? WHERE id = ?").bind(reconciledThrough, habit.id));
    habit.freezeReconciledThrough = reconciledThrough;
  }
  statements.push(env.DB.prepare("UPDATE users SET last_reconciled_date = ? WHERE id = ?").bind(today, user.id));
  if (statements.length > 1 || user.last_reconciled_date !== today) await env.DB.batch(statements);
}

function prevDay(d: string) {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() - 1);
  return t.toISOString().slice(0, 10);
}

export async function getSetting(env: Env, key: string): Promise<string | null> {
  const row = await env.DB.prepare("SELECT value FROM app_settings WHERE key = ?").bind(key).first<{ value: string }>();
  return row?.value ?? null;
}

export async function signupOpen(env: Env): Promise<boolean> {
  return ((await getSetting(env, "signup_mode")) ?? env.SIGNUP_MODE ?? "open") === "open";
}

export async function demoEnabled(env: Env): Promise<boolean> {
  return ((await getSetting(env, "demo_enabled")) ?? env.DEMO_ENABLED ?? "true") === "true";
}

/** Split rows into multi-row INSERT statements that stay under D1's 100 bound-parameter limit. */
export function bulkInsert(env: Env, table: string, columns: string[], rows: unknown[][], verb = "INSERT"): D1PreparedStatement[] {
  const perRow = columns.length;
  const chunk = Math.max(1, Math.floor(99 / perRow));
  const out: D1PreparedStatement[] = [];
  for (let i = 0; i < rows.length; i += chunk) {
    const part = rows.slice(i, i + chunk);
    const placeholders = part.map(() => `(${columns.map(() => "?").join(", ")})`).join(", ");
    out.push(env.DB.prepare(`${verb} INTO ${table} (${columns.join(", ")}) VALUES ${placeholders}`).bind(...part.flat()));
  }
  return out;
}
