// Client-side shapes of API responses.
import type { CheckinStatus, Habit, Rhythm, WeekStart } from "./domain/types";
import type { HabitStats } from "./domain/stats";


export type { CheckinStatus, Habit, Rhythm, WeekStart };
export type { HabitStats } from "./domain/stats";

export interface Me {
  id: string;
  username: string;
  displayName: string | null;
  timezone: string;
  weekStart: WeekStart;
  autoFreeze: boolean;
  nudgeEnabled: boolean;
  nudgeTime: string;
  nudgeMinStreak: number;
  onboarded: boolean;
  isDemo: boolean;
  demoExpiresAt: number | null;
  createdAt: number;
}

export interface MeResponse {
  user: Me;
  sessions: { id: string; label: string; createdAt: number; lastSeenAt: number; current: boolean }[];
  signupOpen: boolean;
  demoEnabled: boolean;
  vapidPublicKey: string | null;
  portfolioUrl: string | null;
}


export interface Task {
  id: string;
  date: string;
  title: string;
  done: boolean;
  completedAt: number | null;
  sortOrder: number;
}

export interface Mindset {
  date: string;
  energy: number | null;
  focus: number | null;
  motivation: number | null;
}

export interface TodayResponse {
  user: Me;
  today: string;
  items: { habit: Habit; status: CheckinStatus | null; checked: boolean; stats: HabitStats }[];
  progress: { done: number; total: number; percent: number };
  tasks: Task[];
  mindset: Mindset;
  atRisk: { habitId: string; name: string; streak: number; canFreeze: boolean }[];
  reflectionPrompt: string | null;
  hasHabits: boolean;
}

export interface GridRow {
  habit: Habit;
  checkins: Record<string, CheckinStatus>;
  stats: HabitStats;
}

export interface GridResponse {
  view: Rhythm;
  month: string;
  today: string;
  weekStart: WeekStart;
  rows: GridRow[];
  sparkline: { date: string; score: number | null }[];
  average: number | null;
  header: { done: number; total: number; percent: number } | null;
}

export interface HabitListItem extends Habit {
  goalIds: string[];
  hasHistory: boolean;
  stats: HabitStats;
}

export interface Goal {
  id: string;
  area: string;
  title: string;
  why: string | null;
  deadline: string | null;
  status: "active" | "completed" | "archived";
  manualProgress: number | null;
  sortOrder: number;
  completedAt: number | null;
  steps: { id: string; title: string; done: boolean; sortOrder: number }[];
  habitIds: string[];
  progress: number;
}
