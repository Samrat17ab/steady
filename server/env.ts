export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  /** Public origin, e.g. https://habits.samratlamsal24.com.np. Falls back to the request origin. */
  APP_URL?: string;
  PORTFOLIO_URL?: string;
  /** "open" | "closed"; the admin panel can override it in app_settings. */
  SIGNUP_MODE?: string;
  /** "true" | "false"; the admin panel can override it in app_settings. */
  DEMO_ENABLED?: string;
  CRON_SECRET?: string;
  /** Shared secret the portfolio admin panel uses for /api/admin/*. */
  ADMIN_API_TOKEN?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  /** Shared with the portfolio gateway; when set, requests without it are sent to APP_URL. */
  PROXY_SECRET?: string;
}

export interface Ctx {
  request: Request;
  env: Env;
  params: Record<string, string>;
  url: URL;
  waitUntil: (p: Promise<unknown>) => void;
}
