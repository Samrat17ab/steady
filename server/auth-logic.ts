// Pure auth timing rules, unit-tested separately from the database code.

export const LOCKOUT_WINDOW_MS = 15 * 60_000;
const DAY_MS = 86_400_000;

/** Given failure timestamps (ms), whether the key is blocked and for how long. */
export function lockoutState(failures: number[], limit: number, now: number): { blocked: boolean; retryMinutes: number } {
  const recent = failures.filter((t) => t > now - LOCKOUT_WINDOW_MS).sort((a, b) => a - b);
  if (recent.length < limit) return { blocked: false, retryMinutes: 0 };
  const liftsAt = recent[recent.length - limit] + LOCKOUT_WINDOW_MS;
  return { blocked: true, retryMinutes: Math.max(1, Math.ceil((liftsAt - now) / 60_000)) };
}

/** Keep me signed in = 30 days, otherwise 12 hours. */
export const sessionExpiry = (remember: boolean, now: number) => now + (remember ? 30 * DAY_MS : 12 * 3_600_000);

/** Sliding expiry is extended at most once per 24 hours of activity. */
export const shouldExtend = (lastSeenAt: number, now: number) => now - lastSeenAt >= DAY_MS;
