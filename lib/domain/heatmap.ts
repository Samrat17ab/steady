import { dayScore } from "./completion";
import { addDays, eachDay, weekStartOf } from "./dates";
import { isDue } from "./targets";
import type { CheckinStatus, Habit, StatusMap, WeekStart } from "./types";

export type HeatCell =
  | { date: string; kind: "out" }
  | { date: string; kind: "score"; score: number | null; level: 0 | 1 | 2 | 3 | 4 }
  | { date: string; kind: "habit"; status: CheckinStatus | "missed" | "unscheduled" | "future" };

export interface Heatmap {
  year: number;
  weeks: HeatCell[][];
  monthStarts: { month: number; week: number }[];
  stats: { checkins: number; activeDays: number; longestStreak: number; averageScore: number | null };
}

export function scoreLevel(score: number | null): 0 | 1 | 2 | 3 | 4 {
  if (score === null || score === 0) return 0;
  if (score <= 25) return 1;
  if (score <= 50) return 2;
  if (score <= 75) return 3;
  return 4;
}

/** 8C: a 53×7 grid for a year, columns are weeks starting on the user's week start. */
export function buildHeatmap(
  habits: Habit[],
  maps: Map<string, StatusMap>,
  year: number,
  today: string,
  weekStart: WeekStart,
  habitId?: string | null,
): Heatmap {
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  const single = habitId ? habits.find((h) => h.id === habitId) ?? null : null;
  const gridStart = weekStartOf(first, weekStart);
  const weeks: HeatCell[][] = [];
  const monthStarts: { month: number; week: number }[] = [];
  let d = gridStart;
  for (let w = 0; w < 54 && d <= last; w++) {
    const col: HeatCell[] = [];
    for (let i = 0; i < 7; i++, d = addDays(d, 1)) {
      if (d < first || d > last) {
        col.push({ date: d, kind: "out" });
        continue;
      }
      if (d.endsWith("-01")) monthStarts.push({ month: +d.slice(5, 7) - 1, week: w });
      if (single) {
        const s = maps.get(single.id)?.get(d);
        const status = d > today ? "future" : !isDue(single, d) ? "unscheduled" : s ?? "missed";
        col.push({ date: d, kind: "habit", status });
      } else {
        const score = d > today ? null : dayScore(habits, maps, d);
        col.push({ date: d, kind: "score", score, level: scoreLevel(score) });
      }
    }
    weeks.push(col);
  }

  const relevant = single ? [single] : habits.filter((h) => !h.archivedAt);
  let checkins = 0;
  const active = new Set<string>();
  for (const h of relevant) {
    for (const [date, s] of maps.get(h.id) ?? []) {
      if (date < first || date > last || s === "frozen") continue;
      checkins++;
      active.add(date);
    }
  }

  let longest = 0;
  for (const h of relevant.filter((x) => x.rhythm === "daily")) {
    let run = 0;
    const statuses = maps.get(h.id) ?? new Map();
    for (const day of eachDay(first, today < last ? today : last)) {
      if (!isDue(h, day)) continue;
      const s = statuses.get(day);
      if (s === "done" || s === "minimum") run++;
      else if (s === "frozen" || day === today) continue;
      else run = 0;
      longest = Math.max(longest, run);
    }
  }

  const scores = eachDay(first, today < last ? today : last)
    .map((day) => dayScore(habits, maps, day))
    .filter((x): x is number => x !== null);
  return {
    year,
    weeks,
    monthStarts,
    stats: {
      checkins,
      activeDays: active.size,
      longestStreak: longest,
      averageScore: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    },
  };
}
