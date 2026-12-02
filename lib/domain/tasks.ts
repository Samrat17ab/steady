import { addDays } from "./dates";

export interface TaskLike {
  date: string;
  done: boolean;
}

/** R9: done ÷ total; no tasks = 0%. */
export function dayProgress(tasks: TaskLike[], date: string) {
  const day = tasks.filter((t) => t.date === date);
  const done = day.filter((t) => t.done).length;
  return { done, total: day.length, percent: day.length ? Math.round((done / day.length) * 100) : 0 };
}

export function weekProgress(tasks: TaskLike[], weekStartDate: string) {
  const end = addDays(weekStartDate, 6);
  const week = tasks.filter((t) => t.date >= weekStartDate && t.date <= end);
  const done = week.filter((t) => t.done).length;
  return { done, total: week.length, percent: week.length ? Math.round((done / week.length) * 100) : 0 };
}
