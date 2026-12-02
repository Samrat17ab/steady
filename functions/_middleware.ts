import type { Env } from "../server/env";
import { safeEqual } from "../server/crypto";
import { securityHeaders } from "../server/headers";
import { getSession } from "../server/session";

const BASE = "/steady";
const PROTECTED = ["/today", "/habits", "/tasks", "/goals", "/insights", "/reflection", "/settings"].map((p) => BASE + p);
const SIGNED_OUT_ONLY = [BASE, `${BASE}/login`, `${BASE}/signup`];

/**
 * 1. Gateway: the app is only served through samratlamsal24.com.np/steady. The
 *    portfolio's proxy adds X-Steady-Proxy; anything else is sent to APP_URL.
 * 2. Auth redirects for pages, and security headers on every response.
 */
export const onRequest: PagesFunction<Env> = async ({ request, env, next }) => {
  const url = new URL(request.url);
  if (env.PROXY_SECRET && !safeEqual(request.headers.get("X-Steady-Proxy") ?? "", env.PROXY_SECRET)) {
    const canonical = env.APP_URL ? new URL(url.pathname.startsWith(BASE) ? url.pathname + url.search : BASE, env.APP_URL).href : null;
    if (canonical && request.method === "GET") return Response.redirect(canonical, 308);
    return new Response("Not found", { status: 404 });
  }

  const path = url.pathname.replace(/\.html$/, "").replace(/\/$/, "") || "/";
  let redirect: string | null = null;
  let setCookie: string | undefined;
  const isApi = path.startsWith(`${BASE}/api/`);

  if (!isApi && request.method === "GET") {
    const isProtected = PROTECTED.some((p) => path === p || path.startsWith(`${p}/`));
    if (isProtected || SIGNED_OUT_ONLY.includes(path)) {
      const session = await getSession(env, request).catch(() => null);
      setCookie = session?.setCookie;
      if (isProtected && !session) redirect = `${BASE}/login?next=${encodeURIComponent(url.pathname + url.search)}`;
      if (!isProtected && session) redirect = `${BASE}/today`;
    }
  }

  // The landing page is out/steady/index.html, which Pages only serves at "/steady/".
  if (!redirect && url.pathname === BASE) redirect = `${BASE}/${url.search}`;
  const res = redirect ? new Response(null, { status: 302, headers: { Location: redirect } }) : await next();
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(securityHeaders(url))) headers.set(k, v);
  if (setCookie) headers.append("Set-Cookie", setCookie);
  if (!isApi && (redirect || PROTECTED.some((p) => path.startsWith(p)))) headers.set("Cache-Control", "private, no-store");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
};
