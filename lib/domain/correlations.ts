import { addDays } from "./dates";
import { isDue } from "./targets";
import type { Habit, MindsetLog, StatusMap } from "./types";

export type Metric = "energy" | "focus" | "motivation";
export type CorrelationMode = "same" | "next";
export type Strength = "Strong" | "Moderate" | "Early signal";

export interface Finding {
  habitId: string;
  habitName: string;
  metric: Metric;
  didMean: number;
  skippedMean: number;
  delta: number;
  effect: number;
  strength: Strength;
  didDays: number;
  skippedDays: number;
}

export interface CorrelationResult {
  positive: Finding[];
  negative: Finding[];
  loggedDays: number;
  unlocked: boolean;
}

const METRICS: Metric[] = ["energy", "focus", "motivation"];
const MIN_GROUP = 5;
export const UNLOCK_DAYS = 14;

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const variance = (xs: number[], m: number) => (xs.length > 1 ? xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1) : 0);
const round1 = (x: number) => Math.round(x * 10) / 10;

export function strengthOf(delta: number, pooledSd: number): { effect: number; strength: Strength | null } {
  if (pooledSd === 0) {
    const a = Math.abs(delta);
    const strength = a >= 1.5 ? "Strong" : a >= 1 ? "Moderate" : a >= 0.5 ? "Early signal" : null;
    return { effect: a === 0 ? 0 : Math.sign(delta) * (a >= 1.5 ? 0.8 : a >= 1 ? 0.5 : a >= 0.5 ? 0.3 : 0), strength };
  }
  const d = delta / pooledSd;
  const a = Math.abs(d);
  return { effect: d, strength: a >= 0.8 ? "Strong" : a >= 0.5 ? "Moderate" : a >= 0.3 ? "Early signal" : null };
}

/**
 * 8A: which daily habits go with better or worse Energy, Focus and Motivation.
 * Window: last 90 days through yesterday, plus today when today has a check-in.
 * "next" mode compares the metric on d+1 with the habit's status on d.
 */
export function computeCorrelations(
  habits: Habit[],
  maps: Map<string, StatusMap>,
  logs: MindsetLog[],
  today: string,
  mode: CorrelationMode,
): CorrelationResult {
  const byDate = new Map(logs.map((l) => [l.date, l]));
  const loggedDays = logs.filter((l) => l.date <= today && (l.energy ?? l.focus ?? l.motivation) !== null).length;
  const result: CorrelationResult = { positive: [], negative: [], loggedDays, unlocked: loggedDays >= UNLOCK_DAYS };
  if (!result.unlocked) return result;

  const todayHasCheckin = [...maps.values()].some((m) => m.has(today));
  const windowEnd = todayHasCheckin ? today : addDays(today, -1);
  const windowStart = addDays(today, -90);
  const findings: Finding[] = [];

  for (const habit of habits) {
    if (habit.rhythm !== "daily" || habit.archivedAt) continue;
    const statuses = maps.get(habit.id) ?? new Map();
    for (const metric of METRICS) {
      const did: number[] = [];
      const skipped: number[] = [];
      for (let d = windowStart; d <= windowEnd; d = addDays(d, 1)) {
        if (!isDue(habit, d)) continue;
        const metricDate = mode === "next" ? addDays(d, 1) : d;
        if (metricDate > today) continue;
        const value = byDate.get(metricDate)?.[metric];
        if (value == null) continue;
        const s = statuses.get(d);
        if (s === "frozen") continue;
        if (s === "done" || s === "minimum") did.push(value);
        else skipped.push(value);
      }
      if (did.length < MIN_GROUP || skipped.length < MIN_GROUP) continue;
      const md = mean(did);
      const ms = mean(skipped);
      const delta = round1(md - ms);
      const pooled = Math.sqrt(((did.length - 1) * variance(did, md) + (skipped.length - 1) * variance(skipped, ms)) / (did.length + skipped.length - 2));
      const { effect, strength } = strengthOf(md - ms, pooled);
      if (!strength) continue;
      findings.push({
        habitId: habit.id,
        habitName: habit.name,
        metric,
        didMean: round1(md),
        skippedMean: round1(ms),
        delta,
        effect: Math.round(effect * 100) / 100,
        strength,
        didDays: did.length,
        skippedDays: skipped.length,
      });
    }
  }
  findings.sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect));
  result.positive = findings.filter((f) => f.delta > 0).slice(0, 5);
  result.negative = findings.filter((f) => f.delta < 0).slice(0, 3);
  return result;
}
