import { eachDay, maxDate, minDate } from "./dates";
import { isDue, periodCredit, periodsBetween, isPeriodMet } from "./targets";
import type { CheckinStatus, Habit, StatusMap, WeekStart } from "./types";

/** R3 credit. Frozen returns null: the day is excluded from the calculation. */
export function credit(s: CheckinStatus | undefined): number | null {
  if (s === "done") return 1;
  if (s === "minimum") return 0.5;
  if (s === "frozen") return null;
  return 0;
}

/**
 * R4: completion percentage over [from, to]. Returns null when there is
 * nothing to measure (shown as "—").
 */
export function completionPercent(habit: Habit, statuses: StatusMap, from: string, to: string, today: string, weekStart: WeekStart): number | null {
  if (habit.rhythm === "daily") return dailyCompletion(habit, statuses, from, to, today);
  return periodCompletion(habit, statuses, from, to, today, weekStart);
}

export function dailyCompletion(habit: Habit, statuses: StatusMap, from: string, to: string, today: string): number | null {
  const start = maxDate(from, habit.startDate);
  const end = minDate(to, today);
  if (end < start) return null;
  let num = 0;
  let den = 0;
  for (const d of eachDay(start, end)) {
    if (!isDue(habit, d)) continue;
    const s = statuses.get(d);
    if (s === "frozen") continue;
    if (d === today && !s) continue;
    den++;
    num += credit(s) ?? 0;
  }
  return den ? Math.round((num / den) * 100) : null;
}

export function periodCompletion(habit: Habit, statuses: StatusMap, from: string, to: string, today: string, weekStart: WeekStart): number | null {
  const first = maxDate(from, habit.startDate);
  const periods = periodsBetween(habit, first, minDate(to, today), weekStart).filter(
    (p) => p.start >= from && p.start <= to && p.end >= habit.startDate,
  );
  const scores: number[] = [];
  for (const p of periods) {
    const current = p.start <= today && today <= p.end;
    if (current && !isPeriodMet(habit, statuses, p)) continue;
    scores.push(Math.min(1, periodCredit(statuses, p) / habit.targetCount));
  }
  if (!scores.length) return null;
  return Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100);
}

/**
 * R4 day score: average credit of the daily habits due on d, excluding frozen
 * ones. Weekly and monthly habits never affect it. null = no score (a gap).
 */
export function dayScore(habits: Habit[], maps: Map<string, StatusMap>, d: string): number | null {
  let num = 0;
  let den = 0;
  for (const h of habits) {
    if (h.rhythm !== "daily" || h.archivedAt || !isDue(h, d)) continue;
    const s = maps.get(h.id)?.get(d);
    if (s === "frozen") continue;
    den++;
    num += credit(s) ?? 0;
  }
  return den ? Math.round((num / den) * 100) : null;
}

export function dayScores(habits: Habit[], maps: Map<string, StatusMap>, from: string, to: string): { date: string; score: number | null }[] {
  if (to < from) return [];
  return eachDay(from, to).map((date) => ({ date, score: dayScore(habits, maps, date) }));
}

export function averageScore(values: (number | null)[]): number | null {
  const v = values.filter((x): x is number => x !== null);
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
}

export const formatPercent = (p: number | null) => (p === null ? "—" : `${p}%`);
