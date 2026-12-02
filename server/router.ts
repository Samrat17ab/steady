import type { Ctx, Env } from "./env";
import { ApiError, errorResponse, json } from "./http";
import { checkOrigin, requireSession, type SessionInfo } from "./session";
import * as auth from "./routes/auth";
import * as me from "./routes/me";
import * as habits from "./routes/habits";
import * as tasks from "./routes/tasks";
import * as goals from "./routes/goals";
import * as insights from "./routes/insights";
import * as extras from "./routes/account-extras";
import { createDemo } from "./routes/demo";

type Handler = (ctx: Ctx & { session: SessionInfo }) => Promise<Response>;
type PublicHandler = (ctx: Ctx) => Promise<Response>;
type Route = { method: string; pattern: RegExp; keys: string[]; auth: boolean; handler: Handler | PublicHandler };

const routes: Route[] = [];
function add(method: string, path: string, handler: Handler | PublicHandler, authRequired = true) {
  const keys: string[] = [];
  const pattern = new RegExp(`^${path.replace(/:(\w+)/g, (_, k) => (keys.push(k), "([^/]+)"))}$`);
  routes.push({ method, pattern, keys, auth: authRequired, handler });
}

add("POST", "/auth/signup", auth.signup, false);
add("POST", "/auth/login", auth.login, false);
add("POST", "/auth/logout", auth.logout, false);
add("POST", "/auth/recover", auth.recover, false);
add("GET", "/auth/username-available", auth.usernameAvailable, false);
add("POST", "/demo", createDemo, false);

add("GET", "/me", me.getMe);
add("PATCH", "/me", me.patchMe);
add("POST", "/me/password", me.changePassword);
add("POST", "/me/recovery-key", me.regenerateRecoveryKey);
add("POST", "/me/logout-others", me.logoutOthers);
add("DELETE", "/me", me.deleteMe);

add("GET", "/habits", habits.listHabits);
add("POST", "/habits", habits.createHabit);
add("GET", "/habits/grid", habits.grid);
add("POST", "/habits/reorder", habits.reorderHabits);
add("PATCH", "/habits/:id", habits.patchHabit);
add("DELETE", "/habits/:id", habits.deleteHabit);
add("POST", "/habits/:id/archive", habits.archiveHabit);
add("POST", "/habits/:id/restore", habits.restoreHabit);
add("PUT", "/checkins", habits.putCheckin);
add("GET", "/today", habits.getToday);

add("GET", "/tasks", tasks.listTasks);
add("POST", "/tasks", tasks.createTask);
add("POST", "/tasks/reorder", tasks.reorderTasks);
add("POST", "/tasks/copy-previous", tasks.copyPrevious);
add("PATCH", "/tasks/:id", tasks.patchTask);
add("DELETE", "/tasks/:id", tasks.deleteTask);
add("GET", "/mindset", tasks.getMindset);
add("PUT", "/mindset", tasks.putMindset);

add("GET", "/goals", goals.listGoals);
add("POST", "/goals", goals.createGoal);
add("GET", "/goals/:id", goals.getGoal);
add("PATCH", "/goals/:id", goals.patchGoal);
add("DELETE", "/goals/:id", goals.deleteGoal);
add("POST", "/goals/:id/steps", goals.addStep);
add("POST", "/goals/:id/steps/reorder", goals.reorderSteps);
add("PATCH", "/goal-steps/:id", goals.patchStep);
add("DELETE", "/goal-steps/:id", goals.deleteStep);

add("GET", "/insights/overview", insights.overview);
add("GET", "/insights/correlations", insights.getCorrelations);
add("GET", "/insights/heatmap", insights.heatmap);
add("GET", "/reflections", insights.listReflections);
add("GET", "/reflections/:month", insights.getReflection);
add("PUT", "/reflections/:month", insights.putReflection);

add("POST", "/push/subscribe", extras.subscribe);
add("DELETE", "/push/subscribe", extras.unsubscribe);
add("POST", "/push/test", extras.testPush);
add("GET", "/tokens", extras.listTokens);
add("POST", "/tokens", extras.createToken);
add("DELETE", "/tokens/:id", extras.revokeToken);
add("GET", "/export", extras.exportData);

export async function handleApi(request: Request, env: Env, waitUntil: Ctx["waitUntil"]): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/steady\/api\/v1/, "").replace(/\/$/, "") || "/";
  try {
    checkOrigin(env, request);
    let methodMismatch = false;
    for (const r of routes) {
      const m = path.match(r.pattern);
      if (!m) continue;
      if (r.method !== request.method) {
        methodMismatch = true;
        continue;
      }
      const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      const ctx: Ctx = { request, env, params, url, waitUntil };
      if (!r.auth) return await (r.handler as PublicHandler)(ctx);
      const session = await requireSession(env, request);
      const res = await (r.handler as Handler)({ ...ctx, session });
      if (session.setCookie) res.headers.append("Set-Cookie", session.setCookie);
      return res;
    }
    if (methodMismatch) throw new ApiError(405, "method_not_allowed", "Method not allowed.");
    return json({ error: { code: "not_found", message: "Not found." } }, 404);
  } catch (e) {
    return errorResponse(e);
  }
}
