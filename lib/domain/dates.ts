import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import type { WeekStart } from "./types";

// All calendar dates are YYYY-MM-DD strings in the user's local calendar.
// Arithmetic on them is done in UTC so DST never shifts a day.

const DAY = 86_400_000;
const toUtc = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const MONTH_RE = /^\d{4}-\d{2}$/;

export function isValidDate(d: string): boolean {
  if (!DATE_RE.test(d)) return false;
  return fromUtc(toUtc(d)) === d;
}

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** The user's current local calendar date. */
export function todayIn(tz: string, now: Date = new Date()): string {
  return format(new TZDate(now.getTime(), tz), "yyyy-MM-dd");
}

/** The user's current local wall-clock time as HH:MM. */
export function localTimeIn(tz: string, now: Date = new Date()): string {
  return format(new TZDate(now.getTime(), tz), "HH:mm");
}

export const addDays = (d: string, n: number) => fromUtc(toUtc(d) + n * DAY);
export const diffDays = (a: string, b: string) => Math.round((toUtc(a) - toUtc(b)) / DAY);
export const weekday = (d: string) => new Date(toUtc(d)).getUTCDay();
export const maxDate = (a: string, b: string) => (a > b ? a : b);
export const minDate = (a: string, b: string) => (a < b ? a : b);

export function weekStartOf(d: string, weekStart: WeekStart): string {
  const offset = (weekday(d) - weekStart + 7) % 7;
  return addDays(d, -offset);
}

export const weekEndOf = (d: string, weekStart: WeekStart) => addDays(weekStartOf(d, weekStart), 6);
export const monthOf = (d: string) => d.slice(0, 7);
export const monthStart = (month: string) => `${month}-01`;

export function daysInMonth(month: string): number {
  const y = +month.slice(0, 4);
  const m = +month.slice(5, 7);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export const monthEnd = (month: string) => `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;

export function addMonths(month: string, n: number): string {
  const y = +month.slice(0, 4);
  const m = +month.slice(5, 7) - 1 + n;
  const date = new Date(Date.UTC(y, m, 1));
  return date.toISOString().slice(0, 7);
}

/** Inclusive list of dates from a to b. */
export function eachDay(a: string, b: string): string[] {
  const out: string[] = [];
  for (let d = a; d <= b; d = addDays(d, 1)) out.push(d);
  return out;
}

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "4 Sep" */
export const shortDate = (d: string) => `${+d.slice(8, 10)} ${SHORT_MONTHS[+d.slice(5, 7) - 1]}`;
/** "12 September" */
export const longDate = (d: string) => `${+d.slice(8, 10)} ${LONG_MONTHS[+d.slice(5, 7) - 1]}`;
/** "September 2026" */
export const monthLabel = (month: string) => `${LONG_MONTHS[+month.slice(5, 7) - 1]} ${month.slice(0, 4)}`;
export const monthName = (month: string) => LONG_MONTHS[+month.slice(5, 7) - 1];
export const shortMonthName = (month: string) => SHORT_MONTHS[+month.slice(5, 7) - 1];
/** dd/mm/yyyy */
export const ddmmyyyy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/** Weekday indexes in display order for the user's week start. */
export const orderedWeekdays = (weekStart: WeekStart) => Array.from({ length: 7 }, (_, i) => (i + weekStart) % 7);
