import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { APP_NAME, LIMITS } from "../lib/config";
import type { RangeKey } from "../lib/domain/insights";
import { rangeBounds } from "../lib/domain/insights";
import { sha256hex } from "./crypto";
import { loadHabitData, userToday, type UserRow } from "./db";
import type { Env } from "./env";
import { ApiError, json } from "./http";
import { hitCounter } from "./rate-limit";
import { addTask, correlations, habitStats, insightsOverview, logCheckin, logMindset, tasksBetween, todayPayload, updateTask, weekRange } from "./services";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("Calendar date, YYYY-MM-DD, in the user's timezone");
const range = z.enum(["7d", "30d", "month", "3m", "year"]).describe("7d, 30d, month (this month), 3m or year (this year)");
const score = z.number().int().min(1).max(10).nullable().optional();

const ok = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] });
const fail = (e: unknown) => ({ isError: true, content: [{ type: "text" as const, text: e instanceof ApiError ? e.message : "Something went wrong." }] });

function buildServer(env: Env, user: UserRow) {
  const server = new McpServer({ name: APP_NAME, version: "1.0.0" });
  const wrap =
    <A,>(fn: (args: A) => Promise<unknown>) =>
    async (args: A) => {
      try {
        return ok(await fn(args));
      } catch (e) {
        return fail(e);
      }
    };

  server.registerTool(
    "get_today",
    { description: "Today's habit list with check-in status and streaks, today's tasks, mindset scores and any streaks at risk.", inputSchema: {} },
    wrap(async () => {
      const t = await todayPayload(env, user);
      return {
        today: t.today,
        progress: t.progress,
        habits: t.items.map((i) => ({ id: i.habit.id, name: i.habit.name, rhythm: i.habit.rhythm, status: i.status, streak: i.stats.currentLabel, minimumVersion: i.habit.minimumVersion })),
        tasks: t.tasks,
        mindset: t.mindset,
        atRisk: t.atRisk,
      };
    }),
  );

  server.registerTool(
    "list_habits",
    { description: "All active habits with this month's completion %, current streak and best streak.", inputSchema: {} },
    wrap(async () => {
      const d = await loadHabitData(env, user);
      return d.habits
        .filter((h) => !h.archivedAt)
        .map((h) => {
          const s = habitStats(h, d.maps.get(h.id) ?? new Map(), d.today, d.weekStart);
          return { id: h.id, name: h.name, rhythm: h.rhythm, targetCount: h.targetCount, percentThisMonth: s.percent, currentStreak: s.currentLabel, bestStreak: s.bestLabel };
        });
    }),
  );

  server.registerTool(
    "get_habit_stats",
    { description: "Completion % and streaks for one habit over a range.", inputSchema: { habitId: z.string().uuid(), range: range.optional() } },
    wrap(async ({ habitId, range: r }: { habitId: string; range?: RangeKey }) => {
      const d = await loadHabitData(env, user);
      const h = d.habits.find((x) => x.id === habitId);
      if (!h) throw new ApiError(404, "not_found", "Habit not found.");
      const { from, to } = rangeBounds(r ?? "30d", d.today);
      const s = habitStats(h, d.maps.get(h.id) ?? new Map(), d.today, d.weekStart, from, to);
      return { habit: h.name, range: r ?? "30d", from, to, percent: s.percent, currentStreak: s.currentLabel, bestStreak: s.bestLabel, full: s.full, minimum: s.minimum, freeze: s.freeze.label };
    }),
  );

  server.registerTool(
    "log_habit",
    {
      description: "Check in a habit: done, minimum (the habit's tiny version) or clear. Date defaults to today. Future dates are rejected.",
      inputSchema: { habitId: z.string().uuid(), date: date.optional(), status: z.enum(["done", "minimum", "clear"]) },
    },
    wrap(async ({ habitId, date: d, status }: { habitId: string; date?: string; status: "done" | "minimum" | "clear" }) => {
      const r = await logCheckin(env, user, habitId, d ?? userToday(user), status === "clear" ? null : status);
      return { checkin: r.checkin, currentStreak: r.stats.currentLabel, percentThisMonth: r.stats.percent };
    }),
  );

  server.registerTool(
    "list_tasks",
    { description: "Tasks for a week (defaults to this week).", inputSchema: { weekStart: date.optional() } },
    wrap(async ({ weekStart }: { weekStart?: string }) => {
      const { start, end } = weekRange(user, userToday(user), weekStart);
      return { weekStart: start, weekEnd: end, tasks: await tasksBetween(env, user.id, start, end) };
    }),
  );

  server.registerTool(
    "add_task",
    { description: "Add a task to a day.", inputSchema: { date, title: z.string().min(1).max(120) } },
    wrap(async ({ date: d, title }: { date: string; title: string }) => addTask(env, user.id, d, title.trim())),
  );

  server.registerTool(
    "set_task_done",
    { description: "Mark a task done or not done.", inputSchema: { taskId: z.string().uuid(), done: z.boolean() } },
    wrap(async ({ taskId, done }: { taskId: string; done: boolean }) => updateTask(env, user.id, taskId, { done })),
  );

  server.registerTool(
    "log_mindset",
    { description: "Log Energy, Focus and Motivation (1–10 each, all optional) for a date up to today.", inputSchema: { date, energy: score, focus: score, motivation: score } },
    wrap(async (a: { date: string; energy?: number | null; focus?: number | null; motivation?: number | null }) => logMindset(env, user, userToday(user), a)),
  );

  server.registerTool(
    "get_insights_summary",
    { description: "Average day score, this-week tiles, habit leaderboard and top streaks over a range.", inputSchema: { range: range.optional() } },
    wrap(async ({ range: r }: { range?: RangeKey }) => {
      const o = await insightsOverview(env, user, null, r ?? "7d");
      return { range: o.range, bounds: o.bounds, averageDayScore: o.series.average, tiles: o.tiles, leaderboard: o.leaderboard.slice(0, 10), topStreaks: o.streaks.rows.slice(0, 10), freezesThisMonth: o.streaks.freezesThisMonth };
    }),
  );

  server.registerTool(
    "get_mindset_correlations",
    { description: "Which habits go with higher or lower Energy, Focus and Motivation. Patterns, not proof of cause.", inputSchema: { mode: z.enum(["same", "next"]).optional() } },
    wrap(async ({ mode }: { mode?: "same" | "next" }) => correlations(env, user, mode ?? "same")),
  );

  return server;
}

/** 8F: stateless Streamable HTTP MCP endpoint, bearer-token auth, 60 calls/minute/token. */
export async function handleMcp(request: Request, env: Env): Promise<Response> {
  const auth = request.headers.get("Authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const unauthorized = json({ error: { code: "unauthorized", message: "A valid personal token is required." } }, 401, { "WWW-Authenticate": "Bearer" });
  if (!token.startsWith("ht_")) return unauthorized;
  const row = await env.DB.prepare(
    "SELECT t.id AS token_id, u.* FROM api_tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ? AND t.revoked_at IS NULL AND u.disabled_at IS NULL AND u.is_demo = 0",
  )
    .bind(await sha256hex(token))
    .first<UserRow & { token_id: string }>();
  if (!row) return unauthorized;
  if (!(await hitCounter(env, `mcp:${row.token_id}`, LIMITS.mcpCallsPerMinute))) {
    return json({ error: { code: "rate_limited", message: "Too many calls. Try again in a minute." } }, 429, { "Retry-After": "60" });
  }
  await env.DB.prepare("UPDATE api_tokens SET last_used_at = ? WHERE id = ?").bind(Date.now(), row.token_id).run();
  const { token_id: _t, ...user } = row;
  void _t;
  const server = buildServer(env, user as UserRow);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(request);
}
