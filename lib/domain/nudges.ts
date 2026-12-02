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

/** The in-app banner: same time and streak rules, ignores the push switches. */
export function bannerAtRisk(user: NudgeUser, habits: Habit[], maps: Map<string, StatusMap>, now: Date): AtRiskHabit[] {
  if (localTimeIn(user.timezone, now) < user.nudgeTime) return [];
  return atRiskHabits(habits, maps, todayIn(user.timezone, now), user.nudgeMinStreak);
}

/** 8D: whether to send a push reminder now, and which habits it covers. */
export function selectNudge(user: NudgeUser, habits: Habit[], maps: Map<string, StatusMap>, now: Date): { today: string; habits: AtRiskHabit[] } | null {
  if (!user.nudgeEnabled) return null;
  const today = todayIn(user.timezone, now);
  if (user.lastNudgedDate === today) return null;
  if (localTimeIn(user.timezone, now) < user.nudgeTime) return null;
  const risky = atRiskHabits(habits, maps, today, user.nudgeMinStreak);
  return risky.length ? { today, habits: risky } : null;
}

export function nudgeMessage(risky: AtRiskHabit[]): { title: string; body: string } {
  if (risky.length === 1) {
    return { title: `${risky[0].streak}-day streak at risk`, body: `${risky[0].name} isn't checked yet today. One tap keeps it going.` };
  }
  const names = risky.map((r) => r.name);
  const body = names.length === 2 ? `${names[0]} and ${names[1]}.` : `${names[0]}, ${names[1]} and ${names.length - 2} more.`;
  return { title: `${risky.length} streaks at risk tonight`, body };
}
