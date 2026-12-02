import { z } from "zod";
import { formatRecoveryKey } from "../lib/domain/auth-rules";
import { isValidTimezone } from "../lib/domain/dates";
import { hashSecret, randomToken, recoveryKeyRaw, safeEqual } from "./crypto";
import { demoEnabled, signupOpen } from "./db";
import type { Env } from "./env";
import { ApiError, errorResponse, json, notFound, parse, readJson } from "./http";
import { pushConfigured } from "./push";
import { createUser } from "./routes/auth";

// Server-to-server admin API. Only the portfolio's Pages Function calls it,
// after checking the portfolio owner's own admin session. Auth is a shared
// bearer secret (ADMIN_API_TOKEN), compared in constant time.

const settingsInput = z.object({ signupMode: z.enum(["open", "closed"]).optional(), demoEnabled: z.boolean().optional() });
const createInput = z.object({
  username: z.string().min(3).max(20),
  password: z.string().min(10).max(128),
  displayName: z.string().trim().max(40).optional().nullable(),
  timezone: z.string().refine(isValidTimezone).optional(),
});

export async function handleAdmin(request: Request, env: Env): Promise<Response> {
  try {
    const header = request.headers.get("Authorization") ?? "";
    if (!env.ADMIN_API_TOKEN || env.ADMIN_API_TOKEN.length < 32 || !safeEqual(header, `Bearer ${env.ADMIN_API_TOKEN}`)) {
      throw new ApiError(401, "unauthorized", "Unauthorized.");
    }
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/steady\/api\/admin/, "").replace(/\/$/, "");
    const m = request.method;
    const db = env.DB;
    const now = Date.now();

    if (m === "GET" && path === "/overview") {
      const [users, demos, active, checkins, week, signups] = await db.batch([
        db.prepare("SELECT COUNT(*) AS n FROM users WHERE is_demo = 0"),
        db.prepare("SELECT COUNT(*) AS n FROM users WHERE is_demo = 1 AND demo_expires_at > ?").bind(now),
        db.prepare("SELECT COUNT(DISTINCT s.user_id) AS n FROM sessions s JOIN users u ON u.id = s.user_id WHERE u.is_demo = 0 AND s.last_seen_at > ?").bind(now - 7 * 86_400_000),
        db.prepare("SELECT COUNT(*) AS n FROM checkins c JOIN users u ON u.id = c.user_id WHERE u.is_demo = 0"),
        db.prepare("SELECT COUNT(*) AS n FROM checkins c JOIN users u ON u.id = c.user_id WHERE u.is_demo = 0 AND c.created_at > ?").bind(now - 7 * 86_400_000),
        db.prepare("SELECT COUNT(*) AS n FROM users WHERE is_demo = 0 AND created_at > ?").bind(now - 7 * 86_400_000),
      ]);
      const n = (r: D1Result) => (r.results[0] as { n: number }).n;
      return json({
        users: n(users),
        liveDemos: n(demos),
        activeThisWeek: n(active),
        checkinsTotal: n(checkins),
        checkinsThisWeek: n(week),
        signupsThisWeek: n(signups),
        signupMode: (await signupOpen(env)) ? "open" : "closed",
        demoEnabled: await demoEnabled(env),
        pushConfigured: pushConfigured(env),
        cronConfigured: !!env.CRON_SECRET,
      });
    }

    if (m === "GET" && path === "/users") {
      const q = (url.searchParams.get("q") ?? "").trim().toLowerCase().replace(/[%_]/g, "");
      const offset = Math.max(0, Number(url.searchParams.get("offset") ?? 0) || 0);
      const includeDemo = url.searchParams.get("demo") === "1";
      const rows = await db
        .prepare(
          `SELECT u.id, u.username, u.display_name, u.timezone, u.is_demo, u.disabled_at, u.created_at,
             (SELECT COUNT(*) FROM habits h WHERE h.user_id = u.id AND h.archived_at IS NULL) AS habits,
             (SELECT COUNT(*) FROM checkins c WHERE c.user_id = u.id) AS checkins,
             (SELECT MAX(last_seen_at) FROM sessions s WHERE s.user_id = u.id) AS last_seen
           FROM users u WHERE (? = 1 OR u.is_demo = 0) AND u.username LIKE ? ORDER BY u.created_at DESC LIMIT 50 OFFSET ?`,
        )
        .bind(includeDemo ? 1 : 0, `%${q}%`, offset)
        .all();
      return json({ users: rows.results, offset });
    }

    if (m === "POST" && path === "/users") {
      const body = parse(createInput, await readJson(request));
      const created = await createUser({ env }, { username: body.username, password: body.password, displayName: body.displayName, timezone: body.timezone ?? "UTC" });
      return json({ username: created.username, recoveryKey: created.recoveryKey }, 201);
    }

    const userAction = path.match(/^\/users\/([0-9a-f-]{36})(?:\/(reset-password|disable|enable))?$/);
    if (userAction) {
      const [, id, action] = userAction;
      const user = await db.prepare("SELECT id, username FROM users WHERE id = ?").bind(id).first<{ id: string; username: string }>();
      if (!user) throw notFound("User not found.");
      if (m === "DELETE" && !action) {
        await db.prepare("DELETE FROM users WHERE id = ?").bind(id).run();
        return json({ ok: true });
      }
      if (m === "POST" && action === "reset-password") {
        const password = randomToken(12);
        const raw = recoveryKeyRaw();
        await db.batch([
          db.prepare("UPDATE users SET password_hash = ?, recovery_key_hash = ? WHERE id = ?").bind(await hashSecret(password), await hashSecret(raw), id),
          db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id),
        ]);
        return json({ username: user.username, temporaryPassword: password, recoveryKey: formatRecoveryKey(raw) });
      }
      if (m === "POST" && (action === "disable" || action === "enable")) {
        await db.batch([
          db.prepare("UPDATE users SET disabled_at = ? WHERE id = ?").bind(action === "disable" ? now : null, id),
          ...(action === "disable" ? [db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id)] : []),
        ]);
        return json({ ok: true });
      }
    }

    if (m === "PUT" && path === "/settings") {
      const body = parse(settingsInput, await readJson(request));
      const statements: D1PreparedStatement[] = [];
      const upsert = (k: string, v: string) => db.prepare("INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(k, v);
      if (body.signupMode) statements.push(upsert("signup_mode", body.signupMode));
      if (body.demoEnabled !== undefined) statements.push(upsert("demo_enabled", String(body.demoEnabled)));
      if (statements.length) await db.batch(statements);
      return json({ signupMode: (await signupOpen(env)) ? "open" : "closed", demoEnabled: await demoEnabled(env) });
    }

    // Local development only: fill an account with the demo data set (npm run seed:local).
    const seed = path.match(/^\/users\/([0-9a-f-]{36})\/seed$/);
    if (m === "POST" && seed) {
      if (!["localhost", "127.0.0.1"].includes(url.hostname)) throw notFound();
      const user = await db.prepare("SELECT id, username, timezone FROM users WHERE id = ?").bind(seed[1]).first<{ id: string; username: string; timezone: string }>();
      if (!user) throw notFound("User not found.");
      const { insertSeed } = await import("./routes/demo");
      await insertSeed(env, user.id, user.timezone, user.username);
      await db.prepare("UPDATE users SET onboarded_at = ? WHERE id = ?").bind(now, user.id).run();
      return json({ ok: true });
    }

    if (m === "POST" && path === "/purge-demos") {
      const r = await db.prepare("DELETE FROM users WHERE is_demo = 1").run();
      return json({ deleted: r.meta.changes ?? 0 });
    }

    throw notFound();
  } catch (e) {
    return errorResponse(e);
  }
}
