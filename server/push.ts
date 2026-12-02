import { buildPushPayload } from "@block65/webcrypto-web-push";
import type { Env } from "./env";

export interface StoredSubscription {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export const pushConfigured = (env: Env) => !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT);

/** Send one Web Push message. Subscriptions answering 404/410 are deleted. Returns true on success. */
export async function sendPush(env: Env, sub: StoredSubscription, message: { title: string; body: string; url: string }): Promise<boolean> {
  if (!pushConfigured(env)) return false;
  try {
    const payload = await buildPushPayload(
      { data: message, options: { ttl: 60 * 60 * 6, urgency: "normal" } },
      { endpoint: sub.endpoint, expirationTime: null, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY },
    );
    const res = await fetch(sub.endpoint, { method: payload.method, headers: payload.headers, body: payload.body });
    if (res.status === 404 || res.status === 410) {
      await env.DB.prepare("DELETE FROM push_subscriptions WHERE id = ?").bind(sub.id).run();
      return false;
    }
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendToUser(env: Env, userId: string, message: { title: string; body: string; url: string }): Promise<number> {
  const subs = await env.DB.prepare("SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?").bind(userId).all<StoredSubscription>();
  const results = await Promise.all(subs.results.map((s) => sendPush(env, s, message)));
  return results.filter(Boolean).length;
}
