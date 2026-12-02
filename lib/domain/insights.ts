import { averageScore, completionPercent, dailyCompletion, dayScore, dayScores } from "./completion";
import { addDays, addMonths, eachDay, monthEnd, monthOf, monthStart, weekStartOf } from "./dates";
import { freezesUsedInMonth } from "./freezes";
import { currentStreak, formatStreak } from "./streaks";
import { isDue, isPeriodMet, periodCredit, periodsBetween } from "./targets";
import type { Habit, StatusMap, WeekStart } from "./types";

export type RangeKey = "7d" | "30d" | "month" | "3m" | "year";
export const RANGE_LABELS: Record<RangeKey, string> = {
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  month: "This month",
  "3m": "Last 3 months",
  year: "This year",
};

export function rangeBounds(range: RangeKey, today: string): { from: string; to: string } {
  switch (range) {
    case "7d":
      return { from: addDays(today, -6), to: today };
    case "30d":
      return { from: addDays(today, -29), to: today };
    case "month":
      return { from: monthStart(monthOf(today)), to: today };
    case "3m":
      return { from: addDays(today, -90), to: today };
    case "year":
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
  }
}

export interface SeriesPoint {
  date: string;
  label: string;
  value: number | null;
}

function habitDayValue(habit: Habit, statuses: StatusMap, d: string): number | null {
  if (!isDue(habit, d)) return null;
  const s = statuses.get(d);
  if (s === "frozen") return null;
  return s === "done" ? 100 : s === "minimum" ? 50 : 0;
}

/** Hero chart series. Ranges longer than 31 days are bucketed into weeks (3m) or months (year). */
export function heroSeries(
  habits: Habit[],
  maps: Map<string, StatusMap>,
  habitId: string | null,
  range: RangeKey,
  today: string,
  weekStart: WeekStart,
): { points: SeriesPoint[]; average: number | null } {
  const { from, to } = rangeBounds(range, today);
  const habit = habitId ? habits.find((h) => h.id === habitId) : undefined;
  let daily: { date: string; value: number | null }[];

  if (habit && habit.rhythm !== "daily") {
    const statuses = maps.get(habit.id) ?? new Map();
    const periods = periodsBetween(habit, from < habit.startDate ? habit.startDate : from, to, weekStart);
    const points = periods.map((p) => {
      const current = p.start <= today && today <= p.end;
      const value = current && !isPeriodMet(habit, statuses, p) ? null : Math.round(Math.min(1, periodCredit(statuses, p) / habit.targetCount) * 100);
      return { date: p.start, label: p.start, value };
    });
    return { points, average: averageScore(points.map((p) => p.value)) };
  }

  if (habit) {
    const statuses = maps.get(habit.id) ?? new Map();
    daily = eachDay(from, to).map((date) => ({ date, value: date === today && !statuses.has(date) ? null : habitDayValue(habit, statuses, date) }));
  } else {
    daily = dayScores(habits, maps, from, to).map((p) => ({ date: p.date, value: p.score }));
  }

  const average = averageScore(daily.map((p) => p.value));
  if (range === "3m") {
    const buckets = new Map<string, (number | null)[]>();
    for (const p of daily) {
      const k = weekStartOf(p.date, weekStart);
      buckets.set(k, [...(buckets.get(k) ?? []), p.value]);
    }
    return { points: [...buckets].map(([date, vs]) => ({ date, label: date, value: averageScore(vs) })), average };
  }
  if (range === "year") {
    const buckets = new Map<string, (number | null)[]>();
    for (const p of daily) buckets.set(monthOf(p.date), [...(buckets.get(monthOf(p.date)) ?? []), p.value]);
    return { points: [...buckets].map(([m, vs]) => ({ date: monthStart(m), label: m, value: averageScore(vs) })), average };
  }
  return { points: daily.map((p) => ({ ...p, label: p.date })), average };
}

export interface Tiles {
  thisWeek: number | null;
  vsLastWeek: number | null;
  bestStreak: { value: number; habitName: string; unit: string } | null;
  needsAttention: string | null;
}

export function statTiles(habits: Habit[], maps: Map<string, StatusMap>, today: string, weekStart: WeekStart): Tiles {
  const ws = weekStartOf(today, weekStart);
  const thisWeekDays = eachDay(ws, today);
  const thisWeek = averageScore(thisWeekDays.map((d) => dayScore(habits, maps, d)));
  const lastWeek = averageScore(thisWeekDays.map((d) => dayScore(habits, maps, addDays(d, -7))));
  const active = habits.filter((h) => !h.archivedAt);

  let best: Tiles["bestStreak"] = null;
  for (const h of active) {
    const s = currentStreak(h, maps.get(h.id) ?? new Map(), today, weekStart);
    if (s > 0 && (!best || s > best.value)) best = { value: s, habitName: h.name, unit: formatStreak(h, s) };
  }

  let needs: { name: string; pct: number } | null = null;
  const from = addDays(today, -13);
  for (const h of active.filter((x) => x.rhythm === "daily")) {
    const dueDays = eachDay(from, today).filter((d) => isDue(h, d)).length;
    if (dueDays < 4) continue;
    const pct = dailyCompletion(h, maps.get(h.id) ?? new Map(), from, today, today);
    if (pct !== null && pct < 100 && (!needs || pct < needs.pct)) needs = { name: h.name, pct };
  }
  return {
    thisWeek,
    vsLastWeek: thisWeek !== null && lastWeek !== null ? thisWeek - lastWeek : null,
    bestStreak: best,
    needsAttention: needs?.name ?? null,
  };
}

export interface LeaderRow {
  habitId: string;
  name: string;
  color: string;
  rhythm: Habit["rhythm"];
  percent: number | null;
}

export function leaderboard(habits: Habit[], maps: Map<string, StatusMap>, range: RangeKey, today: string, weekStart: WeekStart): LeaderRow[] {
  const { from, to } = rangeBounds(range, today);
  return habits
    .filter((h) => !h.archivedAt)
    .map((h) => ({ habitId: h.id, name: h.name, color: h.color, rhythm: h.rhythm, percent: completionPercent(h, maps.get(h.id) ?? new Map(), from, to, today, weekStart) }))
    .sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1));
}

export interface StreakRow {
  habitId: string;
  name: string;
  streak: number;
  label: string;
}

export function topStreaks(habits: Habit[], maps: Map<string, StatusMap>, today: string, weekStart: WeekStart): { rows: StreakRow[]; freezesThisMonth: number } {
  const rows = habits
    .filter((h) => !h.archivedAt)
    .map((h) => {
      const streak = currentStreak(h, maps.get(h.id) ?? new Map(), today, weekStart);
      return { habitId: h.id, name: h.name, streak, label: formatStreak(h, streak) };
    })
    .filter((r) => r.streak > 0)
    .sort((a, b) => b.streak - a.streak);
  return { rows, freezesThisMonth: freezesUsedInMonth(maps, monthOf(today)) };
}

/** 8E: stats for one month (for the reflection header and its snapshot). */
export function monthStats(
  habits: Habit[],
  maps: Map<string, StatusMap>,
  month: string,
  today: string,
  weekStart: WeekStart,
  tasks: { done: number; total: number },
  mindset: { energy: number | null; focus: number | null; motivation: number | null }[],
) {
  const from = monthStart(month);
  const to = monthEnd(month) < today ? monthEnd(month) : today;
  const scores = dayScores(habits, maps, from, to).map((p) => p.score);
  const active = habits.filter((h) => !h.archivedAt);
  const percents = active
    .map((h) => ({ name: h.name, p: completionPercent(h, maps.get(h.id) ?? new Map(), from, to, today, weekStart) }))
    .filter((x): x is { name: string; p: number } => x.p !== null)
    .sort((a, b) => b.p - a.p);
  let longest = 0;
  for (const h of active.filter((x) => x.rhythm === "daily")) {
    let run = 0;
    const st = maps.get(h.id) ?? new Map();
    for (const d of eachDay(from, to)) {
      if (!isDue(h, d)) continue;
      const s = st.get(d);
      if (s === "done" || s === "minimum") run++;
      else if (s === "frozen" || d === today) continue;
      else run = 0;
      longest = Math.max(longest, run);
    }
  }
  const avg = (k: "energy" | "focus" | "motivation") => {
    const v = mindset.map((m) => m[k]).filter((x): x is number => x !== null);
    return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
  };
  return {
    averageDayScore: averageScore(scores),
    bestHabit: percents[0] ? { name: percents[0].name, percent: percents[0].p } : null,
    needsAttention: percents.length > 1 ? { name: percents[percents.length - 1].name, percent: percents[percents.length - 1].p } : null,
    longestStreak: longest,
    freezesUsed: freezesUsedInMonth(maps, month),
    tasks,
    mindset: { energy: avg("energy"), focus: avg("focus"), motivation: avg("motivation") },
  };
}
export type MonthStats = ReturnType<typeof monthStats>;

export const lastTwelveMonths = (today: string) => Array.from({ length: 12 }, (_, i) => addMonths(monthOf(today), -i));
