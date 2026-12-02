import { LIMITS } from "../lib/config";
import { LOCKOUT_WINDOW_MS, lockoutState } from "./auth-logic";
import type { Env } from "./env";
import { ApiError, uuid } from "./http";

// Behind the portfolio gateway the real visitor IP arrives in X-Steady-Client-IP (set by the gateway, which the middleware requires).
export const clientIp = (request: Request) => request.headers.get("X-Steady-Client-IP") || request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For")?.split(",")[0].trim() || "local";

async function failures(env: Env, key: string, now: number): Promise<number[]> {
  const rows = await env.DB.prepare(
    `SELECT created_at FROM login_attempts WHERE key = ? AND success = 0 AND created_at > ?
       AND created_at > COALESCE((SELECT MAX(created_at) FROM login_attempts WHERE key = ? AND success = 1), 0)`,
  )
    .bind(key, now - LOCKOUT_WINDOW_MS, key)
    .all<{ created_at: number }>();
  return rows.results.map((r) => r.created_at);
}

/** Throws 429 when the username or IP has too many recent failures. */
export async function assertNotLocked(env: Env, username: string, ip: string) {
  const now = Date.now();
  const [u, i] = await Promise.all([failures(env, `u:${username}`, now), failures(env, `ip:${ip}`, now)]);
  const us = lockoutState(u, LIMITS.loginFailuresPerUser, now);
  const is = lockoutState(i, LIMITS.loginFailuresPerIp, now);
  const blocked = us.blocked || is.blocked;
  if (blocked) {
    const minutes = Math.max(us.retryMinutes, is.retryMinutes);
    throw new ApiError(429, "rate_limited", `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`, undefined, {
      "Retry-After": String(minutes * 60),
    });
  }
}

export async function recordAttempt(env: Env, username: string, ip: string, success: boolean) {
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO login_attempts (id, key, success, created_at) VALUES (?, ?, ?, ?)").bind(uuid(), `u:${username}`, success ? 1 : 0, now),
    env.DB.prepare("INSERT INTO login_attempts (id, key, success, created_at) VALUES (?, ?, ?, ?)").bind(uuid(), `ip:${ip}`, success ? 1 : 0, now),
  ]);
}

/** Fixed one-minute window counter; returns false when over the limit. */
export async function hitCounter(env: Env, key: string, limit: number, windowMs = 60_000): Promise<boolean> {
  const now = Date.now();
  const windowStart = now - (now % windowMs);
  const row = await env.DB.prepare(
    `INSERT INTO rate_counters (key, window_start, count) VALUES (?, ?, 1)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN window_start = excluded.window_start THEN count + 1 ELSE 1 END,
       window_start = excluded.window_start
     RETURNING count`,
  )
    .bind(key, windowStart)
    .first<{ count: number }>();
  return (row?.count ?? 1) <= limit;
}
