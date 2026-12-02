import type { CheckinStatus, Habit, StatusMap } from "@/lib/domain/types";

export function habit(over: Partial<Habit> = {}): Habit {
  return {
    id: over.id ?? "h1",
    name: "Read",
    color: "blue",
    rhythm: "daily",
    scheduleDays: [0, 1, 2, 3, 4, 5, 6],
    targetCount: 1,
    minimumVersion: null,
    startDate: "2026-01-01",
    sortOrder: 0,
    archivedAt: null,
    freezeReconciledThrough: null,
    ...over,
  };
}

export const map = (entries: Record<string, CheckinStatus>): StatusMap => new Map(Object.entries(entries));

/** Mark every date in [a, b] with a status. */
export function fill(a: string, b: string, s: CheckinStatus = "done"): Record<string, CheckinStatus> {
  const out: Record<string, CheckinStatus> = {};
  for (let d = new Date(`${a}T00:00:00Z`); d.toISOString().slice(0, 10) <= b; d.setUTCDate(d.getUTCDate() + 1)) out[d.toISOString().slice(0, 10)] = s;
  return out;
}
