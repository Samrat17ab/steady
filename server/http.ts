import type { ZodType } from "zod";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
    public headers?: Record<string, string>,
  ) {
    super(message);
  }
}

const BASE_HEADERS = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

export function json(data: unknown, status = 200, headers: Record<string, string> | Headers = {}): Response {
  const h = new Headers(BASE_HEADERS);
  new Headers(headers).forEach((v, k) => h.append(k, v));
  return new Response(JSON.stringify(data), { status, headers: h });
}

export function errorResponse(e: unknown): Response {
  if (e instanceof ApiError) {
    return json({ error: { code: e.code, message: e.message, ...(e.fields ? { fields: e.fields } : {}) } }, e.status, e.headers);
  }
  console.error("Unhandled API error", e instanceof Error ? e.message : "unknown");
  return json({ error: { code: "server_error", message: "Something went wrong. Please try again." } }, 500);
}

export const notFound = (what = "Not found") => new ApiError(404, "not_found", what);
export const badRequest = (message: string, fields?: Record<string, string>) => new ApiError(400, "bad_request", message, fields);

/** Validate a value with a Zod schema, turning issues into the API error shape. */
export function parse<T>(schema: ZodType<T>, value: unknown): T {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  const fields: Record<string, string> = {};
  for (const issue of r.error.issues) {
    const key = issue.path.join(".") || "body";
    fields[key] ??= issue.message;
  }
  throw new ApiError(422, "validation_failed", Object.values(fields)[0] ?? "Check the highlighted fields.", fields);
}

export async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > 100_000) throw new ApiError(413 as number, "too_large", "That request is too large.");
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw badRequest("The request body must be JSON.");
  }
}

export const uuid = () => crypto.randomUUID();
export const bool = (v: unknown) => v === 1 || v === true || v === "1";
