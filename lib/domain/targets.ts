import { addDays, monthEnd, monthOf, monthStart, weekEndOf, weekStartOf } from "./dates";
import type { CheckinStatus, Habit, StatusMap, WeekStart } from "./types";

export interface Period {
  start: string;
  end: string;
}

/** R2: whether a daily habit is due on a date. Archived habits are filtered by callers. */
export function isDue(habit: Habit, d: string): boolean {
  if (d < habit.startDate) return false;
  if (habit.rhythm !== "daily") return true;
  const wd = new Date(`${d}T00:00:00Z`).getUTCDay();
  return habit.scheduleDays.includes(wd);
}

/** The weekly or monthly period that contains a date. */
export function periodOf(habit: Habit, d: string, weekStart: WeekStart): Period {
  if (habit.rhythm === "monthly") {
    const m = monthOf(d);
    return { start: monthStart(m), end: monthEnd(m) };
  }
  return { start: weekStartOf(d, weekStart), end: weekEndOf(d, weekStart) };
}

export const nextPeriodStart = (habit: Habit, p: Period) => addDays(p.end, 1);

/** R3: done and minimum each count 1 toward a period target. */
export function periodCount(statuses: StatusMap, p: Period): number {
  let n = 0;
  for (const [date, s] of statuses) if (date >= p.start && date <= p.end && (s === "done" || s === "minimum")) n++;
  return n;
}

/** R3: credit toward completion %. done = 1, minimum = 0.5. */
export function periodCredit(statuses: StatusMap, p: Period): number {
  let n = 0;
  for (const [date, s] of statuses) if (date >= p.start && date <= p.end) n += s === "done" ? 1 : s === "minimum" ? 0.5 : 0;
  return n;
}

export const isPeriodMet = (habit: Habit, statuses: StatusMap, p: Period) => periodCount(statuses, p) >= habit.targetCount;

/** Every period from the one containing startDate through the one containing `until`. */
export function periodsBetween(habit: Habit, from: string, until: string, weekStart: WeekStart): Period[] {
  const out: Period[] = [];
  if (until < from) return out;
  let p = periodOf(habit, from, weekStart);
  while (p.start <= until) {
    out.push(p);
    p = periodOf(habit, addDays(p.end, 1), weekStart);
  }
  return out;
}

export const isChecked = (s: CheckinStatus | undefined) => s === "done" || s === "minimum";

export interface TodayItem {
  habit: Habit;
  status: CheckinStatus | null;
  checked: boolean;
  periodCount?: number;
}

/**
 * R8: daily habits due today, plus weekly/monthly habits whose current period
 * target is not met or which have a check-in dated today. Unchecked first.
 */
export function todayList(habits: Habit[], maps: Map<string, StatusMap>, today: string, weekStart: WeekStart): TodayItem[] {
  const items: TodayItem[] = [];
  const ordered = habits.filter((h) => !h.archivedAt && h.startDate <= today).sort((a, b) => a.sortOrder - b.sortOrder);
  for (const habit of ordered) {
    const statuses = maps.get(habit.id) ?? new Map();
    const status = statuses.get(today) ?? null;
    if (habit.rhythm === "daily") {
      if (!isDue(habit, today)) continue;
      items.push({ habit, status, checked: isChecked(status ?? undefined) });
    } else {
      const p = periodOf(habit, today, weekStart);
      const count = periodCount(statuses, p);
      if (count < habit.targetCount || status) items.push({ habit, status, checked: isChecked(status ?? undefined), periodCount: count });
    }
  }
  return [...items.filter((i) => !i.checked), ...items.filter((i) => i.checked)];
}

export function todayProgress(items: TodayItem[]) {
  const done = items.filter((i) => i.checked).length;
  return { done, total: items.length, percent: items.length ? Math.round((done / items.length) * 100) : 0 };
}
