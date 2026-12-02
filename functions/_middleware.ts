import type { Env } from "../server/env";
import { securityHeaders } from "../server/headers";
import { getSession } from "../server/session";

const PROTECTED = ["/today", "/habits", "/tasks", "/goals", "/insights", "/reflection", "/settings"];
const SIGNED_OUT_ONLY = ["/", "/login", "/signup"];

/** Redirect signed-out visitors away from app pages, and signed-in visitors away from the landing/auth pages. */
export const onRequest: PagesFunction<Env> = async ({ request, env, next }) => {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\.html$/, "").replace(/\/$/, "") || "/";
  let redirect: string | null = null;
  let setCookie: string | undefined;

  if (!path.startsWith("/api/") && request.method === "GET") {
    const isProtected = PROTECTED.some((p) => path === p || path.startsWith(`${p}/`));
    if (isProtected || SIGNED_OUT_ONLY.includes(path)) {
      const session = await getSession(env, request).catch(() => null);
      setCookie = session?.setCookie;
      if (isProtected && !session) redirect = `/login?next=${encodeURIComponent(url.pathname + url.search)}`;
      if (!isProtected && session) redirect = "/today";
    }
  }

  const res = redirect ? new Response(null, { status: 302, headers: { Location: redirect } }) : await next();
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(securityHeaders(url))) headers.set(k, v);
  if (setCookie) headers.append("Set-Cookie", setCookie);
  if (!path.startsWith("/api/") && (redirect || PROTECTED.some((p) => path.startsWith(p)))) headers.set("Cache-Control", "private, no-store");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
};
