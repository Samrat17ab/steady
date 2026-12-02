import { formatRecoveryKey, normalizeRecoveryKey, passwordProblem, usernameProblem } from "../../lib/domain/auth-rules";
import { loginSchema, recoverSchema, signupSchema } from "../../lib/schemas";
import { DUMMY_HASH, hashSecret, recoveryKeyRaw, verifySecret } from "../crypto";
import { publicUser, signupOpen, type UserRow } from "../db";
import { ApiError, json, parse, readJson, uuid } from "../http";
import { assertNotLocked, clientIp, recordAttempt } from "../rate-limit";
import { clearCookie, createSession, deleteOtherSessions, readSessionToken } from "../session";
import { sha256hex } from "../crypto";
import type { Ctx } from "../env";

const INCORRECT = new ApiError(401, "invalid_credentials", "Incorrect username or password.");

export async function createUser(
  ctx: Pick<Ctx, "env">,
  input: { username: string; password: string; displayName?: string | null; timezone: string },
  opts: { isDemo?: boolean; skipRules?: boolean } = {},
) {
  const username = input.username.trim().toLowerCase();
  if (!opts.skipRules) {
    const u = usernameProblem(username);
    if (u) throw new ApiError(422, "invalid_username", u, { username: u });
    const p = passwordProblem(input.password, username);
    if (p) throw new ApiError(422, "weak_password", p, { password: p });
  }
  const taken = await ctx.env.DB.prepare("SELECT 1 FROM users WHERE username = ?").bind(username).first();
  if (taken) throw new ApiError(409, "username_taken", "That username is taken.", { username: "That username is taken." });
  const raw = recoveryKeyRaw();
  const id = uuid();
  const now = Date.now();
  await ctx.env.DB.prepare(
    "INSERT INTO users (id, username, display_name, password_hash, recovery_key_hash, timezone, week_start, is_demo, demo_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)",
  )
    .bind(
      id,
      username,
      input.displayName?.trim() || null,
      await hashSecret(input.password),
      await hashSecret(raw),
      input.timezone,
      opts.isDemo ? 1 : 0,
      opts.isDemo ? now + 86_400_000 : null,
      now,
    )
    .run();
  return { id, username, recoveryKey: formatRecoveryKey(raw) };
}

export async function signup(ctx: Ctx) {
  if (!(await signupOpen(ctx.env))) throw new ApiError(403, "signups_closed", "Sign-ups are closed.");
  const body = parse(signupSchema, await readJson(ctx.request));
  const created = await createUser(ctx, body);
  const cookie = await createSession(ctx.env, ctx.request, created.id, true);
  return json({ username: created.username, recoveryKey: created.recoveryKey }, 201, { "Set-Cookie": cookie });
}

export async function login(ctx: Ctx) {
  const body = parse(loginSchema, await readJson(ctx.request));
  const username = body.username.trim().toLowerCase();
  const ip = clientIp(ctx.request);
  await assertNotLocked(ctx.env, username, ip);
  const user = await ctx.env.DB.prepare("SELECT * FROM users WHERE username = ?").bind(username).first<UserRow>();
  // Always run one verify so timing doesn't reveal whether the username exists.
  const ok = await verifySecret(body.password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !ok || user.disabled_at || user.is_demo) {
    await recordAttempt(ctx.env, username, ip, false);
    throw INCORRECT;
  }
  await recordAttempt(ctx.env, username, ip, true);
  const cookie = await createSession(ctx.env, ctx.request, user.id, body.remember ?? false);
  return json({ user: publicUser(user) }, 200, { "Set-Cookie": cookie });
}

export async function logout(ctx: Ctx) {
  const token = readSessionToken(ctx.request);
  if (token) await ctx.env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256hex(token)).run();
  return json({ ok: true }, 200, { "Set-Cookie": clearCookie(ctx.request) });
}

export async function recover(ctx: Ctx) {
  const body = parse(recoverSchema, await readJson(ctx.request));
  const username = body.username.trim().toLowerCase();
  const ip = clientIp(ctx.request);
  await assertNotLocked(ctx.env, username, ip);
  const user = await ctx.env.DB.prepare("SELECT * FROM users WHERE username = ?").bind(username).first<UserRow>();
  const ok = await verifySecret(normalizeRecoveryKey(body.recoveryKey), user?.recovery_key_hash ?? DUMMY_HASH);
  if (!user || !ok || user.is_demo || user.disabled_at) {
    await recordAttempt(ctx.env, username, ip, false);
    throw new ApiError(401, "invalid_recovery", "That username and recovery key don't match.");
  }
  const p = passwordProblem(body.newPassword, username);
  if (p) throw new ApiError(422, "weak_password", p, { newPassword: p });
  await recordAttempt(ctx.env, username, ip, true);
  const raw = recoveryKeyRaw();
  await ctx.env.DB.prepare("UPDATE users SET password_hash = ?, recovery_key_hash = ? WHERE id = ?")
    .bind(await hashSecret(body.newPassword), await hashSecret(raw), user.id)
    .run();
  await deleteOtherSessions(ctx.env, user.id, null);
  const cookie = await createSession(ctx.env, ctx.request, user.id, false);
  return json({ recoveryKey: formatRecoveryKey(raw) }, 200, { "Set-Cookie": cookie });
}

export async function usernameAvailable(ctx: Ctx) {
  const u = (ctx.url.searchParams.get("u") ?? "").trim().toLowerCase();
  const problem = usernameProblem(u);
  if (problem) return json({ available: false, reason: problem });
  const taken = await ctx.env.DB.prepare("SELECT 1 FROM users WHERE username = ?").bind(u).first();
  return json({ available: !taken, reason: taken ? "That username is taken." : null });
}
