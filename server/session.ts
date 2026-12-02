import { sessionExpiry, shouldExtend } from "./auth-logic";
import { randomToken, sha256hex } from "./crypto";
import type { UserRow } from "./db";
import type { Env } from "./env";
import { ApiError, uuid } from "./http";

// Scoped to /steady so the cookie never reaches the rest of samratlamsal24.com.np.
const SECURE_NAME = "__Secure-steady_session";
const DEV_NAME = "steady_session";

const isHttps = (request: Request) => new URL(request.url).protocol === "https:";

export function readSessionToken(request: Request): string | null {
  const cookie = request.headers.get("Cookie") ?? "";
  const m = cookie.match(/(?:^|;\s*)(?:__Secure-steady_session|steady_session)=([A-Za-z0-9_-]{20,})/);
  return m?.[1] ?? null;
}

export function sessionCookie(request: Request, token: string, expiresAt: number | null): string {
  const secure = isHttps(request);
  const name = secure ? SECURE_NAME : DEV_NAME;
  const maxAge = expiresAt === null ? 0 : Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
  return `${name}=${token}; Path=/steady; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

export const clearCookie = (request: Request) => sessionCookie(request, "", null);

function uaLabel(ua: string | null): string {
  if (!ua) return "Unknown device";
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "";
  return `${browser}${os ? ` on ${os}` : ""}`;
}

export async function createSession(env: Env, request: Request, userId: string, remember: boolean): Promise<string> {
  const token = randomToken(32);
  const now = Date.now();
  const expiresAt = sessionExpiry(remember, now);
  await env.DB.prepare("INSERT INTO sessions (id, user_id, token_hash, user_agent, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(uuid(), userId, await sha256hex(token), uaLabel(request.headers.get("User-Agent")), now, now, expiresAt)
    .run();
  return sessionCookie(request, token, expiresAt);
}

export interface SessionInfo {
  user: UserRow;
  sessionId: string;
  setCookie?: string;
}

/** Resolve the signed-in user from the cookie, extending the session at most once a day. */
export async function getSession(env: Env, request: Request): Promise<SessionInfo | null> {
  const token = readSessionToken(request);
  if (!token) return null;
  const hash = await sha256hex(token);
  const row = await env.DB.prepare(
    "SELECT s.id AS session_id, s.expires_at, s.last_seen_at, s.created_at AS s_created, u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?",
  )
    .bind(hash)
    .first<UserRow & { session_id: string; expires_at: number; last_seen_at: number; s_created: number }>();
  const now = Date.now();
  if (!row || row.expires_at <= now || row.disabled_at) return null;
  if (row.is_demo && row.demo_expires_at && row.demo_expires_at <= now) return null;
  let setCookie: string | undefined;
  if (shouldExtend(row.last_seen_at, now)) {
    const length = row.expires_at - row.last_seen_at;
    const expiresAt = now + length;
    await env.DB.prepare("UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?").bind(now, expiresAt, row.session_id).run();
    setCookie = sessionCookie(request, token, expiresAt);
  }
  const { session_id, ...user } = row;
  return { user: user as UserRow, sessionId: session_id, setCookie };
}

export async function requireSession(env: Env, request: Request): Promise<SessionInfo> {
  const s = await getSession(env, request);
  if (!s) throw new ApiError(401, "unauthenticated", "Please log in again.");
  return s;
}

/** State-changing cookie requests must come from our own origin. */
export function checkOrigin(env: Env, request: Request) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return;
  const origin = request.headers.get("Origin");
  const expected = env.APP_URL?.replace(/\/$/, "") || new URL(request.url).origin;
  if (!origin || (origin !== expected && origin !== new URL(request.url).origin)) {
    throw new ApiError(403, "bad_origin", "This request came from an unexpected origin.");
  }
}

export async function deleteOtherSessions(env: Env, userId: string, keepId: string | null) {
  if (keepId) await env.DB.prepare("DELETE FROM sessions WHERE user_id = ? AND id != ?").bind(userId, keepId).run();
  else await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId).run();
}
