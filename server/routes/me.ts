import { formatRecoveryKey, passwordProblem } from "../../lib/domain/auth-rules";
import { deleteAccount, mePatch, passwordChange, passwordConfirm } from "../../lib/schemas";
import { hashSecret, recoveryKeyRaw, verifySecret } from "../crypto";
import { demoEnabled, publicUser, signupOpen } from "../db";
import { ApiError, json, parse, readJson } from "../http";
import { clearCookie, deleteOtherSessions, type SessionInfo } from "../session";
import type { Ctx } from "../env";

type AuthedCtx = Ctx & { session: SessionInfo };

export const notInDemo = (s: SessionInfo) => {
  if (s.user.is_demo) throw new ApiError(403, "demo_restricted", "Not available in the demo.");
};

export async function getMe(ctx: AuthedCtx) {
  const sessions = await ctx.env.DB.prepare("SELECT id, user_agent, created_at, last_seen_at FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY last_seen_at DESC")
    .bind(ctx.session.user.id, Date.now())
    .all<{ id: string; user_agent: string; created_at: number; last_seen_at: number }>();
  return json({
    user: publicUser(ctx.session.user),
    sessions: sessions.results.map((s) => ({ id: s.id, label: s.user_agent, createdAt: s.created_at, lastSeenAt: s.last_seen_at, current: s.id === ctx.session.sessionId })),
    signupOpen: await signupOpen(ctx.env),
    demoEnabled: await demoEnabled(ctx.env),
    vapidPublicKey: ctx.env.VAPID_PUBLIC_KEY ?? null,
    portfolioUrl: ctx.env.PORTFOLIO_URL ?? null,
  });
}

export async function patchMe(ctx: AuthedCtx) {
  const body = parse(mePatch, await readJson(ctx.request));
  if (body.nudgeEnabled && ctx.session.user.is_demo) notInDemo(ctx.session);
  const sets: string[] = [];
  const values: unknown[] = [];
  const add = (col: string, v: unknown) => {
    sets.push(`${col} = ?`);
    values.push(v);
  };
  if (body.displayName !== undefined) add("display_name", body.displayName || null);
  if (body.timezone !== undefined) add("timezone", body.timezone);
  if (body.weekStart !== undefined) add("week_start", body.weekStart);
  if (body.autoFreeze !== undefined) add("auto_freeze", body.autoFreeze ? 1 : 0);
  if (body.nudgeEnabled !== undefined) add("nudge_enabled", body.nudgeEnabled ? 1 : 0);
  if (body.nudgeTime !== undefined) add("nudge_time", body.nudgeTime);
  if (body.nudgeMinStreak !== undefined) add("nudge_min_streak", body.nudgeMinStreak);
  if (body.onboarded) add("onboarded_at", Date.now());
  if (sets.length) await ctx.env.DB.prepare(`UPDATE users SET ${sets.join(", ")} WHERE id = ?`).bind(...values, ctx.session.user.id).run();
  const user = await ctx.env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(ctx.session.user.id).first();
  return json({ user: publicUser(user as never) });
}

export async function changePassword(ctx: AuthedCtx) {
  notInDemo(ctx.session);
  const body = parse(passwordChange, await readJson(ctx.request));
  if (!(await verifySecret(body.currentPassword, ctx.session.user.password_hash))) {
    throw new ApiError(401, "wrong_password", "Your current password is incorrect.", { currentPassword: "Incorrect password." });
  }
  const p = passwordProblem(body.newPassword, ctx.session.user.username);
  if (p) throw new ApiError(422, "weak_password", p, { newPassword: p });
  await ctx.env.DB.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(await hashSecret(body.newPassword), ctx.session.user.id).run();
  await deleteOtherSessions(ctx.env, ctx.session.user.id, ctx.session.sessionId);
  return json({ ok: true });
}

export async function regenerateRecoveryKey(ctx: AuthedCtx) {
  notInDemo(ctx.session);
  const body = parse(passwordConfirm, await readJson(ctx.request));
  if (!(await verifySecret(body.password, ctx.session.user.password_hash))) {
    throw new ApiError(401, "wrong_password", "Your password is incorrect.", { password: "Incorrect password." });
  }
  const raw = recoveryKeyRaw();
  await ctx.env.DB.prepare("UPDATE users SET recovery_key_hash = ? WHERE id = ?").bind(await hashSecret(raw), ctx.session.user.id).run();
  return json({ recoveryKey: formatRecoveryKey(raw) });
}

export async function logoutOthers(ctx: AuthedCtx) {
  await deleteOtherSessions(ctx.env, ctx.session.user.id, ctx.session.sessionId);
  return json({ ok: true });
}

export async function deleteMe(ctx: AuthedCtx) {
  const body = parse(deleteAccount, await readJson(ctx.request));
  const user = ctx.session.user;
  if (body.username.trim().toLowerCase() !== user.username) throw new ApiError(422, "confirm_mismatch", "Type your username exactly.", { username: "Doesn't match." });
  if (!user.is_demo && !(await verifySecret(body.password, user.password_hash))) {
    throw new ApiError(401, "wrong_password", "Your password is incorrect.", { password: "Incorrect password." });
  }
  await ctx.env.DB.prepare("DELETE FROM users WHERE id = ?").bind(user.id).run();
  return json({ ok: true }, 200, { "Set-Cookie": clearCookie(ctx.request) });
}
