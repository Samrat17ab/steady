-- Steady schema (Cloudflare D1 / SQLite). Dates are TEXT 'YYYY-MM-DD',
-- timestamps are INTEGER milliseconds, booleans are INTEGER 0/1, ids are UUID text.

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT,
  password_hash TEXT NOT NULL,
  recovery_key_hash TEXT,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  week_start INTEGER NOT NULL DEFAULT 0 CHECK (week_start IN (0, 1)),
  auto_freeze INTEGER NOT NULL DEFAULT 1,
  nudge_enabled INTEGER NOT NULL DEFAULT 0,
  nudge_time TEXT NOT NULL DEFAULT '20:00',
  nudge_min_streak INTEGER NOT NULL DEFAULT 2,
  last_nudged_date TEXT,
  last_reconciled_date TEXT,
  onboarded_at INTEGER,
  is_demo INTEGER NOT NULL DEFAULT 0,
  demo_expires_at INTEGER,
  disabled_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX users_demo ON users (is_demo, demo_expires_at);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  user_agent TEXT,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);
CREATE INDEX sessions_expires ON sessions (expires_at);

CREATE TABLE login_attempts (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL,
  success INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX login_attempts_key ON login_attempts (key, created_at);

CREATE TABLE habits (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  rhythm TEXT NOT NULL CHECK (rhythm IN ('daily', 'weekly', 'monthly')),
  schedule_days TEXT NOT NULL DEFAULT '[0,1,2,3,4,5,6]',
  target_count INTEGER NOT NULL DEFAULT 1,
  minimum_version TEXT,
  start_date TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  archived_at INTEGER,
  freeze_reconciled_through TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX habits_user ON habits (user_id, sort_order);

CREATE TABLE checkins (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  habit_id TEXT NOT NULL REFERENCES habits (id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('done', 'minimum', 'frozen')),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'auto_freeze')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (habit_id, date)
);
CREATE INDEX checkins_user_date ON checkins (user_id, date);

CREATE TABLE tasks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  title TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  completed_at INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX tasks_user_date ON tasks (user_id, date, sort_order);

CREATE TABLE mindset_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  energy INTEGER CHECK (energy BETWEEN 1 AND 10),
  focus INTEGER CHECK (focus BETWEEN 1 AND 10),
  motivation INTEGER CHECK (motivation BETWEEN 1 AND 10),
  updated_at INTEGER NOT NULL,
  UNIQUE (user_id, date)
);

CREATE TABLE goals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  area TEXT NOT NULL,
  title TEXT NOT NULL,
  why TEXT,
  deadline TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
  manual_progress INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 0,
  completed_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX goals_user ON goals (user_id);

CREATE TABLE goal_steps (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  goal_id TEXT NOT NULL REFERENCES goals (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX goal_steps_goal ON goal_steps (goal_id);
CREATE INDEX goal_steps_user ON goal_steps (user_id);

CREATE TABLE goal_habits (
  goal_id TEXT NOT NULL REFERENCES goals (id) ON DELETE CASCADE,
  habit_id TEXT NOT NULL REFERENCES habits (id) ON DELETE CASCADE,
  PRIMARY KEY (goal_id, habit_id)
);
CREATE INDEX goal_habits_habit ON goal_habits (habit_id);

CREATE TABLE reflections (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  went_well TEXT NOT NULL DEFAULT '',
  slipped TEXT NOT NULL DEFAULT '',
  change TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  stats_snapshot TEXT,
  updated_at INTEGER NOT NULL,
  UNIQUE (user_id, month)
);

CREATE TABLE push_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX push_user ON push_subscriptions (user_id);

CREATE TABLE api_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  last_used_at INTEGER,
  revoked_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX api_tokens_user ON api_tokens (user_id);

-- Fixed-window counters (MCP rate limit).
CREATE TABLE rate_counters (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);

-- Switches the portfolio admin panel can change without a redeploy.
CREATE TABLE app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
