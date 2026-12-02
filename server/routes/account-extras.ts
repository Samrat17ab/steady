import { strToU8, zipSync } from "fflate";
import { pushSubscription, tokenCreate } from "../../lib/schemas";
import { randomToken, sha256hex } from "../crypto";
import { publicUser } from "../db";
import type { Ctx } from "../env";
import { ApiError, json, notFound, parse, readJson, uuid } from "../http";
import { pushConfigured, sendToUser } from "../push";
import type { SessionInfo } from "../session";
import { notInDemo } from "./me";
import { z } from "zod";

type AuthedCtx = Ctx & { session: SessionInfo };

export async function subscribe(ctx: AuthedCtx) {
  notInDemo(ctx.session);
  if (!pushConfigured(ctx.env)) throw new ApiError(503, "push_unconfigured", "Reminders aren't set up on this server yet.");
  const body = parse(pushSubscription, await readJson(ctx.request));
  await ctx.env.DB.prepare(
    `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`,
  )
    .bind(uuid(), ctx.session.user.id, body.endpoint, body.keys.p256dh, body.keys.auth, (ctx.request.headers.get("User-Agent") ?? "").slice(0, 120), Date.now())
    .run();
  return json({ ok: true }, 201);
}

export async function unsubscribe(ctx: AuthedCtx) {
  const { endpoint } = parse(z.object({ endpoint: z.string().url() }), await readJson(ctx.request));
  await ctx.env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?").bind(endpoint, ctx.session.user.id).run();
  return json({ ok: true });
}

export async function testPush(ctx: AuthedCtx) {
  notInDemo(ctx.session);
  const sent = await sendToUser(ctx.env, ctx.session.user.id, { title: "Reminders are on", body: "This is how a streak-at-risk reminder will look.", url: "/steady/today" });
  if (!sent) throw new ApiError(409, "no_subscription", "Enable reminders on this device first.");
  return json({ sent });
}

export async function listTokens(ctx: AuthedCtx) {
  const rows = await ctx.env.DB.prepare("SELECT id, name, last_used_at, created_at FROM api_tokens WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC")
    .bind(ctx.session.user.id)
    .all<{ id: string; name: string; last_used_at: number | null; created_at: number }>();
  return json({ tokens: rows.results.map((t) => ({ id: t.id, name: t.name, lastUsedAt: t.last_used_at, createdAt: t.created_at })) });
}

export async function createToken(ctx: AuthedCtx) {
  notInDemo(ctx.session);
  const { name } = parse(tokenCreate, await readJson(ctx.request));
  const count = await ctx.env.DB.prepare("SELECT COUNT(*) AS n FROM api_tokens WHERE user_id = ? AND revoked_at IS NULL").bind(ctx.session.user.id).first<{ n: number }>();
  if ((count?.n ?? 0) >= 10) throw new ApiError(422, "too_many_tokens", "Revoke a token before creating another.");
  const token = `ht_${randomToken(32)}`;
  const id = uuid();
  await ctx.env.DB.prepare("INSERT INTO api_tokens (id, user_id, name, token_hash, created_at) VALUES (?, ?, ?, ?, ?)").bind(id, ctx.session.user.id, name, await sha256hex(token), Date.now()).run();
  return json({ id, name, token }, 201);
}

export async function revokeToken(ctx: AuthedCtx) {
  const r = await ctx.env.DB.prepare("UPDATE api_tokens SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL").bind(Date.now(), ctx.params.id, ctx.session.user.id).run();
  if (!r.meta.changes) throw notFound("Token not found.");
  return json({ ok: true });
}

const EXPORT_TABLES: [string, string][] = [
  ["habits", "SELECT id, name, color, rhythm, schedule_days, target_count, minimum_version, start_date, sort_order, archived_at, created_at FROM habits WHERE user_id = ?"],
  ["checkins", "SELECT habit_id, date, status, source, created_at FROM checkins WHERE user_id = ? ORDER BY date"],
  ["tasks", "SELECT id, date, title, done, completed_at, sort_order, created_at FROM tasks WHERE user_id = ? ORDER BY date, sort_order"],
  ["mindset_logs", "SELECT date, energy, focus, motivation FROM mindset_logs WHERE user_id = ? ORDER BY date"],
  ["goals", "SELECT id, area, title, why, deadline, status, manual_progress, completed_at, created_at FROM goals WHERE user_id = ?"],
  ["goal_steps", "SELECT id, goal_id, title, done, sort_order FROM goal_steps WHERE user_id = ?"],
  ["goal_habits", "SELECT gh.goal_id, gh.habit_id FROM goal_habits gh JOIN goals g ON g.id = gh.goal_id WHERE g.user_id = ?"],
  ["reflections", "SELECT month, went_well, slipped, change, notes, updated_at FROM reflections WHERE user_id = ?"],
];

function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n");
}

export async function exportData(ctx: AuthedCtx) {
  notInDemo(ctx.session);
  const format = ctx.url.searchParams.get("format") === "csv" ? "csv" : "json";
  const results = await ctx.env.DB.batch(EXPORT_TABLES.map(([, sql]) => ctx.env.DB.prepare(sql).bind(ctx.session.user.id)));
  const tables = Object.fromEntries(EXPORT_TABLES.map(([name], i) => [name, results[i].results as Record<string, unknown>[]]));
  const stamp = new Date().toISOString().slice(0, 10);
  if (format === "json") {
    const body = JSON.stringify({ exportedAt: new Date().toISOString(), user: publicUser(ctx.session.user), ...tables }, null, 2);
    return new Response(body, {
      headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="steady-export-${stamp}.json"`, "Cache-Control": "no-store" },
    });
  }
  const files: Record<string, Uint8Array> = { "user.csv": strToU8(toCsv([publicUser(ctx.session.user) as unknown as Record<string, unknown>])) };
  for (const [name, rows] of Object.entries(tables)) files[`${name}.csv`] = strToU8(toCsv(rows));
  const zip = zipSync(files);
  return new Response(zip, {
    headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="steady-export-${stamp}.zip"`, "Cache-Control": "no-store" },
  });
}
