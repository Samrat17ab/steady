import { addDays } from "./dates";
import { isDue, isPeriodMet, periodOf, periodsBetween } from "./targets";
import type { Habit, StatusMap, WeekStart } from "./types";

const counts = (s: string | undefined) => s === "done" || s === "minimum";

/** R5: current streak of a daily habit. */
export function dailyCurrentStreak(habit: Habit, statuses: StatusMap, today: string): number {
  let streak = 0;
  for (let d = today; d >= habit.startDate; d = addDays(d, -1)) {
    if (!isDue(habit, d)) continue;
    const s = statuses.get(d);
    if (d === today) {
      if (counts(s)) streak++;
      continue; // empty or frozen today never breaks
    }
    if (counts(s)) streak++;
    else if (s === "frozen") continue;
    else break;
  }
  return streak;
}

/** Streak counted up to (not including) date d, using the earlier-day rules. */
export function streakBefore(habit: Habit, statuses: StatusMap, d: string): number {
  let streak = 0;
  for (let x = addDays(d, -1); x >= habit.startDate; x = addDays(x, -1)) {
    if (!isDue(habit, x)) continue;
    const s = statuses.get(x);
    if (counts(s)) streak++;
    else if (s === "frozen") continue;
    else break;
  }
  return streak;
}

/** R5: longest run in the habit's history under the same rules. */
export function dailyBestStreak(habit: Habit, statuses: StatusMap, today: string): number {
  let best = 0;
  let run = 0;
  for (let d = habit.startDate; d <= today; d = addDays(d, 1)) {
    if (!isDue(habit, d)) continue;
    const s = statuses.get(d);
    if (counts(s)) run++;
    else if (s === "frozen" || d === today) continue;
    else run = 0;
    if (run > best) best = run;
  }
  return best;
}

/** R5: weekly/monthly streaks count periods that met their target. */
export function periodCurrentStreak(habit: Habit, statuses: StatusMap, today: string, weekStart: WeekStart): number {
  if (today < habit.startDate) return 0;
  const periods = periodsBetween(habit, habit.startDate, today, weekStart);
  let streak = 0;
  for (let i = periods.length - 1; i >= 0; i--) {
    const met = isPeriodMet(habit, statuses, periods[i]);
    if (i === periods.length - 1) {
      if (met) streak++;
      continue;
    }
    if (met) streak++;
    else break;
  }
  return streak;
}

export function periodBestStreak(habit: Habit, statuses: StatusMap, today: string, weekStart: WeekStart): number {
  if (today < habit.startDate) return 0;
  const periods = periodsBetween(habit, habit.startDate, today, weekStart);
  let best = 0;
  let run = 0;
  periods.forEach((p, i) => {
    if (isPeriodMet(habit, statuses, p)) run++;
    else if (i !== periods.length - 1) run = 0;
    best = Math.max(best, run);
  });
  return best;
}

export function currentStreak(habit: Habit, statuses: StatusMap, today: string, weekStart: WeekStart): number {
  return habit.rhythm === "daily" ? dailyCurrentStreak(habit, statuses, today) : periodCurrentStreak(habit, statuses, today, weekStart);
}

export function bestStreak(habit: Habit, statuses: StatusMap, today: string, weekStart: WeekStart): number {
  return habit.rhythm === "daily" ? dailyBestStreak(habit, statuses, today) : periodBestStreak(habit, statuses, today, weekStart);
}

/** "4d", "3w", "2m" */
export function formatStreak(habit: Pick<Habit, "rhythm">, n: number): string {
  return `${n}${habit.rhythm === "daily" ? "d" : habit.rhythm === "weekly" ? "w" : "m"}`;
}

export { periodOf };
