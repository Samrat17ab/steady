// App-wide constants. Everything that is not a secret or a per-deployment
// switch lives here so the whole app reads it from one place.

export const APP_NAME = "Steady";

/** The app is served under samratlamsal24.com.np/steady (Next.js basePath). */
export const BASE_PATH = "/steady";
/** Prefix a site path for places Next.js does not rewrite (fetch, <a>, img, location.*). */
export const withBase = (path: string) => `${BASE_PATH}${path}`;
export const APP_TAGLINE = "One calm dashboard for your habits, tasks and goals";
export const DEFAULT_WEEK_START: 0 | 1 = 0; // 0 = Sunday, 1 = Monday
export const DEFAULT_NUDGE_TIME = "20:00";
export const ACCENT = "#3D8BFD";

export const HABIT_COLORS = {
  blue: "#3D8BFD",
  violet: "#A78BFA",
  pink: "#F472B6",
  coral: "#F2675E",
  orange: "#FF8A3D",
  amber: "#FFC940",
  green: "#34D399",
  cyan: "#22D3EE",
} as const;
export type HabitColor = keyof typeof HABIT_COLORS;
export const HABIT_COLOR_KEYS = Object.keys(HABIT_COLORS) as HabitColor[];

export const AREAS = [
  { key: "health", label: "Health & Fitness" },
  { key: "mind", label: "Mind & Wellbeing" },
  { key: "career", label: "Career & Work" },
  { key: "finances", label: "Finances" },
  { key: "learning", label: "Learning & Growth" },
  { key: "relationships", label: "Relationships" },
  { key: "family", label: "Family & Friends" },
  { key: "creativity", label: "Creativity & Hobbies" },
  { key: "home", label: "Home & Environment" },
  { key: "fun", label: "Fun & Adventure" },
] as const;
export type AreaKey = (typeof AREAS)[number]["key"];
export const AREA_KEYS = AREAS.map((a) => a.key) as AreaKey[];
export const areaLabel = (key: string) => AREAS.find((a) => a.key === key)?.label ?? key;

export type StarterHabit = {
  name: string;
  rhythm: "daily" | "weekly" | "monthly";
  targetCount: number;
  minimumVersion?: string;
  color: HabitColor;
};

export const STARTER_HABITS: StarterHabit[] = [
  { name: "Wake up at 6am", rhythm: "daily", targetCount: 1, color: "amber" },
  { name: "Meditation", rhythm: "daily", targetCount: 1, color: "violet" },
  { name: "Gym", rhythm: "daily", targetCount: 1, color: "coral", minimumVersion: "10-minute walk" },
  { name: "Read 10 pages", rhythm: "daily", targetCount: 1, color: "blue", minimumVersion: "Read 1 page" },
  { name: "Eat healthy", rhythm: "daily", targetCount: 1, color: "green" },
  { name: "Plan next day", rhythm: "daily", targetCount: 1, color: "cyan" },
  { name: "Journaling", rhythm: "daily", targetCount: 1, color: "pink" },
  { name: "Cold shower", rhythm: "daily", targetCount: 1, color: "cyan" },
  { name: "No social media", rhythm: "daily", targetCount: 1, color: "orange" },
  { name: "Long run", rhythm: "weekly", targetCount: 3, color: "green" },
  { name: "Call family", rhythm: "weekly", targetCount: 1, color: "pink" },
  { name: "Review the monthly budget", rhythm: "monthly", targetCount: 1, color: "amber" },
];

export const RESERVED_USERNAMES = ["admin", "root", "api", "demo", "support", "settings", "login", "signup", "me", "system"];

export const LIMITS = {
  maxTasksPerDay: 30,
  maxLiveDemos: 200,
  demosPerIpPerHour: 5,
  loginFailuresPerUser: 5,
  loginFailuresPerIp: 20,
  lockoutMinutes: 15,
  mcpCallsPerMinute: 60,
  correlationUnlockDays: 14,
};
