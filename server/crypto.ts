// WebCrypto helpers. Cloudflare Workers can't run native argon2, so passwords
// use PBKDF2-SHA256 at the 100,000 iterations Workers allow (see DECISIONS.md).

const enc = new TextEncoder();
const PBKDF2_ITERATIONS = 100_000;

export function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(n));
}

export function base64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64url(s: string): Uint8Array<ArrayBuffer> {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

export async function sha256hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

async function derive(secret: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

/** Format: pbkdf2$<iterations>$<salt b64url>$<hash b64url> */
export async function hashSecret(secret: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await derive(secret, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${base64url(salt)}$${base64url(hash)}`;
}

export async function verifySecret(secret: string, stored: string): Promise<boolean> {
  const [scheme, iter, salt, hash] = stored.split("$");
  if (scheme !== "pbkdf2" || !iter || !salt || !hash) return false;
  const actual = await derive(secret, fromBase64url(salt), Number(iter));
  return safeEqual(base64url(actual), hash);
}

/** A fixed hash used to keep login timing the same for unknown usernames. */
export const DUMMY_HASH = "pbkdf2$100000$c3RlYWR5LWR1bW15LXNhbHQ$Z5x0gV9yR3JcVnqvR3kq9b1y9rN2l3m0QkH4qkS2yXo";

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
/** 24 random base32 characters. */
export function recoveryKeyRaw(): string {
  return Array.from(randomBytes(24), (b) => B32[b % 32]).join("");
}

export const randomToken = (bytes = 32) => base64url(randomBytes(bytes));
