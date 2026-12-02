import { addDays, WEEKDAY_LONG, WEEKDAY_SHORT, weekday, weekEndOf, weekStartOf } from "./dates";
import { streakBefore } from "./streaks";
import { isDue } from "./targets";
import type { Habit, StatusMap, WeekStart } from "./types";

/** The frozen date in the week containing d, if any. */
export function frozenDateInWeek(statuses: StatusMap, d: string, weekStart: WeekStart): string | null {
  const start = weekStartOf(d, weekStart);
  const end = weekEndOf(d, weekStart);
  for (const [date, s] of statuses) if (s === "frozen" && date >= start && date <= end) return date;
  return null;
}

export type FreezeCheck = { ok: true } | { ok: false; reason: string };

/**
 * R6 eligibility. Manual freezes are allowed for today (planned rest) and for
 * dates in the current or previous week; auto-freeze only for past dates.
 */
export function canFreeze(
  habit: Habit,
  statuses: StatusMap,
  d: string,
  today: string,
  weekStart: WeekStart,
  opts: { manual: boolean },
): FreezeCheck {
  if (habit.rhythm !== "daily") return { ok: false, reason: "Freezes are for daily habits." };
  if (habit.archivedAt) return { ok: false, reason: "This habit is archived." };
  if (d > today) return { ok: false, reason: "You can't freeze a future day." };
  if (!isDue(habit, d)) return { ok: false, reason: "This day isn't scheduled." };
  if (d === today && !opts.manual) return { ok: false, reason: "Today can only be frozen by hand." };
  if (opts.manual && d < addDays(weekStartOf(today, weekStart), -7)) return { ok: false, reason: "Only this week or last week can be frozen." };
  const existing = statuses.get(d);
  if (existing && existing !== "frozen") return { ok: false, reason: "This day already has a check-in." };
  const used = frozenDateInWeek(statuses, d, weekStart);
  if (used && used !== d) return { ok: false, reason: `Freeze used this week, resets ${WEEKDAY_LONG[weekStart]}.` };
  if (streakBefore(habit, statuses, d) < 2) return { ok: false, reason: "A freeze protects a streak of 2 or more." };
  return { ok: true };
}

export interface FreezeState {
  available: boolean;
  usedOn: string | null;
  label: string;
}

export function freezeState(habit: Habit, statuses: StatusMap, today: string, weekStart: WeekStart): FreezeState {
  if (habit.rhythm !== "daily") return { available: false, usedOn: null, label: "Freezes are for daily habits" };
  const usedOn = frozenDateInWeek(statuses, today, weekStart);
  if (usedOn) return { available: false, usedOn, label: `Freeze used on ${WEEKDAY_SHORT[weekday(usedOn)]}` };
  return { available: true, usedOn: null, label: "1 freeze available this week" };
}

/**
 * R6 auto-freeze. Walks due dates after freezeReconciledThrough (or from the
 * start date) through yesterday and returns the dates to freeze. Pure and
 * idempotent: running it again on the result returns no new dates.
 */
export function reconcileFreezes(
  habit: Habit,
  statuses: StatusMap,
  today: string,
  weekStart: WeekStart,
): { freeze: string[]; reconciledThrough: string } {
  const yesterday = addDays(today, -1);
  const freeze: string[] = [];
  if (habit.rhythm !== "daily" || habit.archivedAt) return { freeze, reconciledThrough: yesterday };
  const from = habit.freezeReconciledThrough ? addDays(habit.freezeReconciledThrough, 1) : habit.startDate;
  const working: StatusMap = new Map(statuses);
  for (let d = from; d <= yesterday; d = addDays(d, 1)) {
    if (!isDue(habit, d) || working.has(d)) continue;
    if (canFreeze(habit, working, d, today, weekStart, { manual: false }).ok) {
      working.set(d, "frozen");
      freeze.push(d);
    }
  }
  return { freeze, reconciledThrough: yesterday > (habit.freezeReconciledThrough ?? "") ? yesterday : habit.freezeReconciledThrough! };
}

export function freezesUsedInMonth(maps: Map<string, StatusMap>, month: string): number {
  let n = 0;
  for (const m of maps.values()) for (const [d, s] of m) if (s === "frozen" && d.startsWith(month)) n++;
  return n;
}
