import { localTimeIn, todayIn } from "./dates";
import { dailyCurrentStreak } from "./streaks";
import { isDue } from "./targets";
import type { Habit, StatusMap } from "./types";

export interface NudgeUser {
  timezone: string;
  nudgeEnabled: boolean;
  nudgeTime: string;
  nudgeMinStreak: number;
  lastNudgedDate: string | null;
}

export interface AtRiskHabit {
  habitId: string;
  name: string;
  streak: number;
}

/** Daily habits due today, unchecked today, with a streak ≥ minStreak. */
export function atRiskHabits(habits: Habit[], maps: Map<string, StatusMap>, today: string, minStreak: number): AtRiskHabit[] {
  const out: AtRiskHabit[] = [];
  for (const h of [...habits].sort((a, b) => a.sortOrder - b.sortOrder)) {
    if (h.rhythm !== "daily" || h.archivedAt || !isDue(h, today)) continue;
    const statuses = maps.get(h.id) ?? new Map();
    if (statuses.has(today)) continue;
    const streak = dailyCurrentStreak(h, statuses, today);
    if (streak >= minStreak) out.push({ habitId: h.id, name: h.name, streak });
  }
  return out.sort((a, b) => b.streak - a.streak);
}

/** The Today banner (in-app only; Steady never sends reminders): streaks at risk after the evening time. */
export function bannerAtRisk(user: NudgeUser, habits: Habit[], maps: Map<string, StatusMap>, now: Date): AtRiskHabit[] {
  if (localTimeIn(user.timezone, now) < user.nudgeTime) return [];
  return atRiskHabits(habits, maps, todayIn(user.timezone, now), user.nudgeMinStreak);
}
