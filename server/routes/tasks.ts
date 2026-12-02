import { addDays } from "../../lib/domain/dates";
import { dateSchema, mindsetInput, reorderInput, taskCreate, taskPatch } from "../../lib/schemas";
import { userToday } from "../db";
import type { Ctx } from "../env";
import { ApiError, json, notFound, parse, readJson, uuid } from "../http";
import { addTask, logMindset, mindsetBetween, tasksBetween, updateTask, weekRange } from "../services";
import type { SessionInfo } from "../session";
import { z } from "zod";

type AuthedCtx = Ctx & { session: SessionInfo };

export async function listTasks(ctx: AuthedCtx) {
  const today = userToday(ctx.session.user);
  const param = ctx.url.searchParams.get("weekStart");
  const { start, end } = weekRange(ctx.session.user, today, param ? parse(dateSchema, param) : null);
  const [tasks, mindset, prev] = await Promise.all([
    tasksBetween(ctx.env, ctx.session.user.id, start, end),
    mindsetBetween(ctx.env, ctx.session.user.id, start, end),
    tasksBetween(ctx.env, ctx.session.user.id, addDays(start, -1), addDays(start, -1)),
  ]);
  return json({ weekStart: start, weekEnd: end, today, tasks, mindset, previousDayCount: prev.length });
}

export async function createTask(ctx: AuthedCtx) {
  const body = parse(taskCreate, await readJson(ctx.request));
  return json({ task: await addTask(ctx.env, ctx.session.user.id, body.date, body.title) }, 201);
}

export async function patchTask(ctx: AuthedCtx) {
  const body = parse(taskPatch, await readJson(ctx.request));
  return json({ task: await updateTask(ctx.env, ctx.session.user.id, ctx.params.id, body) });
}

export async function deleteTask(ctx: AuthedCtx) {
  const r = await ctx.env.DB.prepare("DELETE FROM tasks WHERE id = ? AND user_id = ?").bind(ctx.params.id, ctx.session.user.id).run();
  if (!r.meta.changes) throw notFound("Task not found.");
  return json({ ok: true });
}

/** Reorder within a day; tasks may arrive from another day (drag between cards). */
export async function reorderTasks(ctx: AuthedCtx) {
  const { ids, date } = parse(reorderInput, await readJson(ctx.request));
  if (!date) throw new ApiError(422, "missing_date", "A date is required.");
  if (ids.length > 30) throw new ApiError(422, "too_many_tasks", "A day can hold up to 30 tasks.");
  await ctx.env.DB.batch(ids.map((id, i) => ctx.env.DB.prepare("UPDATE tasks SET sort_order = ?, date = ? WHERE id = ? AND user_id = ?").bind(i, date, id, ctx.session.user.id)));
  return json({ ok: true });
}

export async function copyPrevious(ctx: AuthedCtx) {
  const { date } = parse(z.object({ date: dateSchema }), await readJson(ctx.request));
  const existing = await tasksBetween(ctx.env, ctx.session.user.id, date, date);
  if (existing.length) throw new ApiError(409, "not_empty", "This day already has tasks.");
  const prev = await tasksBetween(ctx.env, ctx.session.user.id, addDays(date, -1), addDays(date, -1));
  const now = Date.now();
  const created = prev.slice(0, 30).map((t, i) => ({ id: uuid(), date, title: t.title, done: false, completedAt: null, sortOrder: i }));
  if (created.length) {
    await ctx.env.DB.batch(
      created.map((t) => ctx.env.DB.prepare("INSERT INTO tasks (id, user_id, date, title, done, sort_order, created_at) VALUES (?, ?, ?, ?, 0, ?, ?)").bind(t.id, ctx.session.user.id, date, t.title, t.sortOrder, now)),
    );
  }
  return json({ tasks: created }, 201);
}

export async function getMindset(ctx: AuthedCtx) {
  const from = parse(dateSchema, ctx.url.searchParams.get("from"));
  const to = parse(dateSchema, ctx.url.searchParams.get("to"));
  return json({ logs: await mindsetBetween(ctx.env, ctx.session.user.id, from, to) });
}

export async function putMindset(ctx: AuthedCtx) {
  const body = parse(mindsetInput, await readJson(ctx.request));
  return json({ log: await logMindset(ctx.env, ctx.session.user, userToday(ctx.session.user), body) });
}
