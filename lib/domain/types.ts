export type Rhythm = "daily" | "weekly" | "monthly";
export type CheckinStatus = "done" | "minimum" | "frozen";
export type WeekStart = 0 | 1;

export interface Habit {
  id: string;
  name: string;
  color: string;
  rhythm: Rhythm;
  /** Weekdays 0 (Sun) … 6 (Sat). Daily habits only. */
  scheduleDays: number[];
  targetCount: number;
  minimumVersion: string | null;
  /** YYYY-MM-DD */
  startDate: string;
  sortOrder: number;
  archivedAt: string | null;
  freezeReconciledThrough: string | null;
}

export interface Checkin {
  habitId: string;
  date: string;
  status: CheckinStatus;
  source?: "manual" | "auto_freeze";
}

/** One habit's check-ins keyed by YYYY-MM-DD. */
export type StatusMap = Map<string, CheckinStatus>;

export interface MindsetLog {
  date: string;
  energy: number | null;
  focus: number | null;
  motivation: number | null;
}

export function statusMapsByHabit(checkins: Checkin[]): Map<string, StatusMap> {
  const maps = new Map<string, StatusMap>();
  for (const c of checkins) {
    let m = maps.get(c.habitId);
    if (!m) maps.set(c.habitId, (m = new Map()));
    m.set(c.date, c.status);
  }
  return maps;
}
