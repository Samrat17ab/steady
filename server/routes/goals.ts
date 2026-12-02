import { areaProgress, goalProgress } from "../../lib/domain/goals";
import { AREA_KEYS } from "../../lib/config";
import { addDays } from "../../lib/domain/dates";
import { goalInput, goalPatch, reorderInput, stepInput, stepPatch } from "../../lib/schemas";
import { loadHabitData } from "../db";
import type { Ctx } from "../env";
import { ApiError, json, notFound, parse, readJson, uuid } from "../http";
import { habitStats } from "../services";
import type { SessionInfo } from "../session";

type AuthedCtx = Ctx & { session: SessionInfo };

interface GoalRow {
  id: string;
  area: string;
  title: string;
  why: string | null;
  deadline: string | null;
  status: "active" | "completed" | "archived";
  manual_progress: number | null;
  sort_order: number;
  completed_at: number | null;
  created_at: number;
}
interface StepRow {
  id: string;
  goal_id: string;
  title: string;
  done: number;
  sort_order: number;
}

async function loadGoals(ctx: AuthedCtx, goalId?: string) {
  const uid = ctx.session.user.id;
  const [g, s, l] = await ctx.env.DB.batch([
    goalId
      ? ctx.env.DB.prepare("SELECT * FROM goals WHERE user_id = ? AND id = ?").bind(uid, goalId)
      : ctx.env.DB.prepare("SELECT * FROM goals WHERE user_id = ? ORDER BY sort_order, created_at").bind(uid),
    ctx.env.DB.prepare("SELECT * FROM goal_steps WHERE user_id = ? ORDER BY sort_order").bind(uid),
    ctx.env.DB.prepare("SELECT gh.goal_id, gh.habit_id FROM goal_habits gh JOIN goals g ON g.id = gh.goal_id WHERE g.user_id = ?").bind(uid),
  ]);
  const steps = s.results as unknown as StepRow[];
  const links = l.results as { goal_id: string; habit_id: string }[];
  return (g.results as unknown as GoalRow[]).map((row) => {
    const st = steps.filter((x) => x.goal_id === row.id).map((x) => ({ id: x.id, title: x.title, done: !!x.done, sortOrder: x.sort_order }));
    const goal = {
      id: row.id,
      area: row.area,
      title: row.title,
      why: row.why,
      deadline: row.deadline,
      status: row.status,
      manualProgress: row.manual_progress,
      sortOrder: row.sort_order,
      completedAt: row.completed_at,
      steps: st,
      habitIds: links.filter((x) => x.goal_id === row.id).map((x) => x.habit_id),
    };
    return { ...goal, progress: goalProgress(goal) };
  });
}

async function ownedGoal(ctx: AuthedCtx, id: string) {
  const row = await ctx.env.DB.prepare("SELECT id FROM goals WHERE id = ? AND user_id = ?").bind(id, ctx.session.user.id).first();
  if (!row) throw notFound("Goal not found.");
}

async function ownedHabitIds(ctx: AuthedCtx, ids: string[]) {
  if (!ids.length) return [];
  const rows = await ctx.env.DB.prepare(`SELECT id FROM habits WHERE user_id = ? AND id IN (${ids.map(() => "?").join(",")})`).bind(ctx.session.user.id, ...ids).all<{ id: string }>();
  return rows.results.map((r) => r.id);
}

export async function listGoals(ctx: AuthedCtx) {
  const goals = await loadGoals(ctx);
  const data = await loadHabitData(ctx.env, ctx.session.user);
  const areas = AREA_KEYS.map((key) => ({
    key,
    progress: areaProgress(goals, key),
    count: goals.filter((g) => g.area === key && g.status !== "archived").length,
  }));
  const habits = data.habits.filter((h) => !h.archivedAt).map((h) => ({ id: h.id, name: h.name, color: h.color }));
  return json({ goals, areas, habits, today: data.today });
}

export async function getGoal(ctx: AuthedCtx) {
  const [goal] = await loadGoals(ctx, ctx.params.id);
  if (!goal) throw notFound("Goal not found.");
  const data = await loadHabitData(ctx.env, ctx.session.user);
  const linked = data.habits
    .filter((h) => goal.habitIds.includes(h.id))
    .map((h) => {
      const stats = habitStats(h, data.maps.get(h.id) ?? new Map(), data.today, data.weekStart, addDays(data.today, -29), data.today);
      return { id: h.id, name: h.name, color: h.color, rhythm: h.rhythm, percent30: stats.percent, currentLabel: stats.currentLabel };
    });
  const habits = data.habits.filter((h) => !h.archivedAt).map((h) => ({ id: h.id, name: h.name, color: h.color }));
  return json({ goal, linked, habits, today: data.today });
}

export async function createGoal(ctx: AuthedCtx) {
  const body = parse(goalInput, await readJson(ctx.request));
  const id = uuid();
  const count = await ctx.env.DB.prepare("SELECT COALESCE(MAX(sort_order), -1) AS max FROM goals WHERE user_id = ?").bind(ctx.session.user.id).first<{ max: number }>();
  const habitIds = await ownedHabitIds(ctx, body.habitIds ?? []);
  await ctx.env.DB.batch([
    ctx.env.DB.prepare("INSERT INTO goals (id, user_id, area, title, why, deadline, status, manual_progress, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)").bind(
      id, ctx.session.user.id, body.area, body.title, body.why || null, body.deadline ?? null, body.steps?.length ? null : body.manualProgress ?? 0, (count?.max ?? -1) + 1, Date.now(),
    ),
    ...(body.steps ?? []).map((t, i) => ctx.env.DB.prepare("INSERT INTO goal_steps (id, user_id, goal_id, title, done, sort_order) VALUES (?, ?, ?, ?, 0, ?)").bind(uuid(), ctx.session.user.id, id, t, i)),
    ...habitIds.map((h) => ctx.env.DB.prepare("INSERT INTO goal_habits (goal_id, habit_id) VALUES (?, ?)").bind(id, h)),
  ]);
  const [goal] = await loadGoals(ctx, id);
  return json({ goal }, 201);
}

export async function patchGoal(ctx: AuthedCtx) {
  await ownedGoal(ctx, ctx.params.id);
  const body = parse(goalPatch, await readJson(ctx.request));
  const sets: string[] = [];
  const values: unknown[] = [];
  const add = (c: string, v: unknown) => {
    sets.push(`${c} = ?`);
    values.push(v);
  };
  if (body.area !== undefined) add("area", body.area);
  if (body.title !== undefined) add("title", body.title);
  if (body.why !== undefined) add("why", body.why || null);
  if (body.deadline !== undefined) add("deadline", body.deadline);
  if (body.manualProgress !== undefined) add("manual_progress", body.manualProgress);
  if (body.status !== undefined) {
    add("status", body.status);
    add("completed_at", body.status === "completed" ? Date.now() : null);
  }
  const statements: D1PreparedStatement[] = [];
  if (sets.length) statements.push(ctx.env.DB.prepare(`UPDATE goals SET ${sets.join(", ")} WHERE id = ?`).bind(...values, ctx.params.id));
  if (body.habitIds) {
    const ids = await ownedHabitIds(ctx, body.habitIds);
    statements.push(ctx.env.DB.prepare("DELETE FROM goal_habits WHERE goal_id = ?").bind(ctx.params.id));
    for (const h of ids) statements.push(ctx.env.DB.prepare("INSERT INTO goal_habits (goal_id, habit_id) VALUES (?, ?)").bind(ctx.params.id, h));
  }
  if (statements.length) await ctx.env.DB.batch(statements);
  const [goal] = await loadGoals(ctx, ctx.params.id);
  return json({ goal });
}

export async function deleteGoal(ctx: AuthedCtx) {
  await ownedGoal(ctx, ctx.params.id);
  await ctx.env.DB.prepare("DELETE FROM goals WHERE id = ?").bind(ctx.params.id).run();
  return json({ ok: true });
}

export async function addStep(ctx: AuthedCtx) {
  await ownedGoal(ctx, ctx.params.id);
  const body = parse(stepInput, await readJson(ctx.request));
  const c = await ctx.env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(MAX(sort_order), -1) AS max FROM goal_steps WHERE goal_id = ?").bind(ctx.params.id).first<{ n: number; max: number }>();
  if ((c?.n ?? 0) >= 30) throw new ApiError(422, "too_many_steps", "A goal can have up to 30 steps.");
  const id = uuid();
  await ctx.env.DB.prepare("INSERT INTO goal_steps (id, user_id, goal_id, title, done, sort_order) VALUES (?, ?, ?, ?, 0, ?)").bind(id, ctx.session.user.id, ctx.params.id, body.title, (c?.max ?? -1) + 1).run();
  const [goal] = await loadGoals(ctx, ctx.params.id);
  return json({ goal }, 201);
}

export async function patchStep(ctx: AuthedCtx) {
  const step = await ctx.env.DB.prepare("SELECT goal_id FROM goal_steps WHERE id = ? AND user_id = ?").bind(ctx.params.id, ctx.session.user.id).first<{ goal_id: string }>();
  if (!step) throw notFound("Step not found.");
  const body = parse(stepPatch, await readJson(ctx.request));
  if (body.title !== undefined) await ctx.env.DB.prepare("UPDATE goal_steps SET title = ? WHERE id = ?").bind(body.title, ctx.params.id).run();
  if (body.done !== undefined) await ctx.env.DB.prepare("UPDATE goal_steps SET done = ? WHERE id = ?").bind(body.done ? 1 : 0, ctx.params.id).run();
  const [goal] = await loadGoals(ctx, step.goal_id);
  return json({ goal });
}

export async function deleteStep(ctx: AuthedCtx) {
  const step = await ctx.env.DB.prepare("SELECT goal_id FROM goal_steps WHERE id = ? AND user_id = ?").bind(ctx.params.id, ctx.session.user.id).first<{ goal_id: string }>();
  if (!step) throw notFound("Step not found.");
  await ctx.env.DB.prepare("DELETE FROM goal_steps WHERE id = ?").bind(ctx.params.id).run();
  const [goal] = await loadGoals(ctx, step.goal_id);
  return json({ goal });
}

export async function reorderSteps(ctx: AuthedCtx) {
  await ownedGoal(ctx, ctx.params.id);
  const { ids } = parse(reorderInput, await readJson(ctx.request));
  await ctx.env.DB.batch(ids.map((id, i) => ctx.env.DB.prepare("UPDATE goal_steps SET sort_order = ? WHERE id = ? AND goal_id = ? AND user_id = ?").bind(i, id, ctx.params.id, ctx.session.user.id)));
  const [goal] = await loadGoals(ctx, ctx.params.id);
  return json({ goal });
}
