"use client";

import { BASE_PATH, withBase } from "./config";

// Thin JSON client for /api/v1. Errors carry the API's { code, message, fields } shape.

export class ApiClientError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE_PATH}/api/v1${path}`, {
      method: init.method ?? "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: init.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: init.signal,
    });
  } catch {
    throw new ApiClientError(0, "network", "You're offline or the server can't be reached.");
  }
  const data: { error?: { code?: string; message?: string; fields?: Record<string, string> } } | null = res.headers.get("Content-Type")?.includes("application/json") ? ((await res.json().catch(() => null)) as { error?: { code?: string; message?: string; fields?: Record<string, string> } } | null) : null;
  if (!res.ok) {
    const err = data?.error ?? {};
    if (res.status === 401 && !path.startsWith("/auth/") && typeof window !== "undefined") {
      const next = encodeURIComponent(location.pathname + location.search);
      location.assign(withBase(`/login?next=${next}`));
    }
    throw new ApiClientError(res.status, err.code ?? "error", err.message ?? "Something went wrong. Please try again.", err.fields);
  }
  return data as T;
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");
