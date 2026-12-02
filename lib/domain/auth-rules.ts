import { RESERVED_USERNAMES } from "../config";

export const USERNAME_RE = /^[a-z0-9_]+$/;

export function usernameProblem(raw: string): string | null {
  const u = raw.trim().toLowerCase();
  if (u.length < 3 || u.length > 20) return "Use 3–20 characters.";
  if (!USERNAME_RE.test(u)) return "Use lowercase letters, numbers and underscores.";
  if (RESERVED_USERNAMES.includes(u) || u.startsWith("demo_")) return "That username is reserved.";
  return null;
}

const COMMON = ["password", "1234567890", "qwertyuiop", "letmein", "iloveyou", "welcome", "abcdefghij", "0987654321", "passw0rd", "password1"];

/**
 * Server-side password rules. The sign-up form also requires a zxcvbn score
 * of 2 or more; the server repeats the checks that do not need the zxcvbn
 * dictionaries (too large for a Worker bundle).
 */
export function passwordProblem(password: string, username: string): string | null {
  if (password.length < 10) return "Use at least 10 characters.";
  if (password.length > 128) return "Use at most 128 characters.";
  if (username && password.toLowerCase().includes(username.toLowerCase())) return "Don't include your username.";
  const lower = password.toLowerCase();
  if (COMMON.some((c) => lower.includes(c))) return "That password is too common.";
  if (new Set(password).size < 5) return "Use a less repetitive password.";
  return null;
}

/** 24 base32 characters in groups of four. */
export function formatRecoveryKey(raw: string): string {
  return raw.match(/.{1,4}/g)!.join("-");
}

export const normalizeRecoveryKey = (key: string) => key.toUpperCase().replace(/[^A-Z2-7]/g, "");

/** Only same-origin relative paths are accepted as a post-login destination. */
export function safeNext(next: string | null | undefined, fallback = "/steady/today"): string {
  if (!next || !next.startsWith("/steady/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
