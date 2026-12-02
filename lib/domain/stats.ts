import { completionPercent } from "./completion";
import { monthEnd, monthOf, monthStart } from "./dates";
import { canFreeze, freezeState } from "./freezes";
import { bestStreak, currentStreak, formatStreak } from "./streaks";
import { isPeriodMet, periodCount, periodOf } from "./targets";
import type { Habit, StatusMap, WeekStart } from "./types";

/** Per-habit stats shown in rows and returned by mutations. Range defaults to the current month. */
export function habitStats(habit: Habit, statuses: StatusMap, today: string, weekStart: WeekStart, from?: string, to?: string) {
  const month = monthOf(today);
  const f = from ?? monthStart(month);
  const t = to ?? monthEnd(month);
  let full = 0;
  let minimum = 0;
  for (const [d, s] of statuses) {
    if (d < f || d > t) continue;
    if (s === "done") full++;
    if (s === "minimum") minimum++;
  }
  const current = currentStreak(habit, statuses, today, weekStart);
  const best = bestStreak(habit, statuses, today, weekStart);
  const period = habit.rhythm === "daily" ? null : periodOf(habit, today, weekStart);
  return {
    percent: completionPercent(habit, statuses, f, t, today, weekStart),
    currentStreak: current,
    bestStreak: best,
    currentLabel: formatStreak(habit, current),
    bestLabel: formatStreak(habit, best),
    freeze: freezeState(habit, statuses, today, weekStart),
    canFreezeToday: canFreeze(habit, statuses, today, today, weekStart, { manual: true }),
    full,
    minimum,
    periodCount: period ? periodCount(statuses, period) : null,
    periodMet: period ? isPeriodMet(habit, statuses, period) : null,
  };
}
export type HabitStats = ReturnType<typeof habitStats>;
