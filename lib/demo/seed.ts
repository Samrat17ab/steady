import { addDays, addMonths, eachDay, monthOf, weekday, weekStartOf } from "../domain/dates";
import type { CheckinStatus, Rhythm } from "../domain/types";

// Deterministic demo data (section 12), generated relative to the visitor's
// local "today". The same seed and today always produce the same data.

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFromString(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

export interface SeedHabit {
  id: string;
  name: string;
  color: string;
  rhythm: Rhythm;
  scheduleDays: number[];
  targetCount: number;
  minimumVersion: string | null;
  startDate: string;
  sortOrder: number;
}

export interface DemoData {
  habits: SeedHabit[];
  checkins: { habitId: string; date: string; status: CheckinStatus }[];
  tasks: { id: string; date: string; title: string; done: boolean; sortOrder: number }[];
  mindset: { date: string; energy: number; focus: number; motivation: number }[];
  goals: { id: string; area: string; title: string; why: string | null; deadline: string | null; status: "active" | "completed"; manualProgress: number | null; sortOrder: number }[];
  steps: { id: string; goalId: string; title: string; done: boolean; sortOrder: number }[];
  goalHabits: { goalId: string; habitId: string }[];
  reflection: { month: string; wentWell: string; slipped: string; change: string; notes: string };
}

const ALL = [0, 1, 2, 3, 4, 5, 6];
const DAILY: [string, string, number, string | null, number[]][] = [
  ["Wake up at 6am", "amber", 0.62, null, ALL],
  ["Meditation", "violet", 0.68, "2 mindful breaths", ALL],
  ["Gym", "coral", 0.7, "10-minute walk", [1, 2, 3, 4, 5, 6]],
  ["Read 10 pages", "blue", 0.82, "Read 1 page", ALL],
  ["Eat healthy", "green", 0.55, null, ALL],
  ["Plan next day", "cyan", 0.5, null, ALL],
  ["Journaling", "pink", 0.6, null, ALL],
  ["Cold shower", "cyan", 0.36, null, ALL],
  ["No social media", "orange", 0.7, null, ALL],
];

const TASK_POOL = [
  "Buy groceries", "Reply to emails", "Call the bank", "Clean the desk", "Prepare slides", "Book dentist visit", "Water the plants",
  "Update resume", "Review pull request", "Plan the weekend", "Pay electricity bill", "Go for a walk", "Back up photos", "Write blog draft",
  "Fix the bike", "Send invoice", "Order a birthday gift", "Read an article", "Tidy the inbox", "Meal prep for the week", "Try a new recipe",
];

export function generateDemoData(today: string, seed: number, makeId: () => string): DemoData {
  const rand = mulberry32(seed);
  const start = addDays(today, -89);
  const habits: SeedHabit[] = [];
  const checkins: DemoData["checkins"] = [];
  const doneOn = new Map<string, Set<string>>();

  DAILY.forEach(([name, color, rate, minimum, days], i) => {
    const id = makeId();
    habits.push({ id, name, color, rhythm: "daily", scheduleDays: days, targetCount: 1, minimumVersion: minimum, startDate: start, sortOrder: i });
    const set = new Set<string>();
    doneOn.set(name, set);
    for (const d of eachDay(start, addDays(today, -1))) {
      if (!days.includes(weekday(d))) continue;
      const weekend = weekday(d) === 0 || weekday(d) === 6;
      const streakZone = name === "No social media" && d >= addDays(today, -23);
      const p = streakZone ? 1 : rate * (weekend ? 0.72 : 1);
      if (rand() < p) {
        const status: CheckinStatus = minimum && rand() < 0.14 ? "minimum" : "done";
        checkins.push({ habitId: id, date: d, status });
        set.add(d);
      }
    }
    // A few already done today, so the Today list looks lived-in.
    if (i % 3 === 0 && days.includes(weekday(today))) {
      checkins.push({ habitId: id, date: today, status: "done" });
      set.add(today);
    }
  });

  const weekly: [string, string, number][] = [["Long run", "green", 3], ["Call family", "pink", 1]];
  weekly.forEach(([name, color, target], i) => {
    const id = makeId();
    habits.push({ id, name, color, rhythm: "weekly", scheduleDays: ALL, targetCount: target, minimumVersion: name === "Long run" ? "15-minute jog" : null, startDate: start, sortOrder: DAILY.length + i });
    for (let ws = weekStartOf(start, 0); ws <= today; ws = addDays(ws, 7)) {
      const hits = rand() < 0.75 ? target : Math.max(0, target - 1 - Math.floor(rand() * 2));
      const picked = new Set<string>();
      for (let k = 0; k < hits; k++) {
        const d = addDays(ws, Math.floor(rand() * 7));
        if (d < start || d > today || picked.has(d)) continue;
        picked.add(d);
        checkins.push({ habitId: id, date: d, status: "done" });
      }
    }
  });

  const monthly: [string, string][] = [["Plan a fun day", "blue"], ["Declutter one space", "violet"], ["Review the monthly budget", "amber"]];
  monthly.forEach(([name, color], i) => {
    const id = makeId();
    habits.push({ id, name, color, rhythm: "monthly", scheduleDays: ALL, targetCount: 1, minimumVersion: null, startDate: start, sortOrder: DAILY.length + weekly.length + i });
    for (let m = monthOf(start); m <= monthOf(today); m = addMonths(m, 1)) {
      const current = m === monthOf(today);
      if (current && i === 2) continue; // leave one pending this month
      if (!current && rand() < 0.15) continue;
      const day = String(Math.min(+today.slice(8, 10), 3 + Math.floor(rand() * 20))).padStart(2, "0");
      const d = current ? `${m}-${String(Math.max(1, +today.slice(8, 10) - i)).padStart(2, "0")}` : `${m}-${day}`;
      if (d >= start && d <= today) checkins.push({ habitId: id, date: d, status: "done" });
    }
  });

  // Mindset: about 80% of days; Gym/Meditation lift Energy and Focus, No social media lifts Motivation.
  const mindset: DemoData["mindset"] = [];
  const clamp = (x: number) => Math.max(1, Math.min(10, Math.round(x)));
  for (const d of eachDay(start, today)) {
    if (rand() > 0.8 && d !== today) continue;
    const gym = doneOn.get("Gym")!.has(d);
    const med = doneOn.get("Meditation")!.has(d);
    const nsm = doneOn.get("No social media")!.has(d);
    const noise = () => rand() * 2 - 1;
    mindset.push({
      date: d,
      energy: clamp(4.6 + (gym ? 2.2 : 0) + (med ? 0.8 : 0) + noise()),
      focus: clamp(4.4 + (med ? 2 : 0) + (gym ? 0.9 : 0) + noise()),
      motivation: clamp(4.8 + (nsm ? 2.1 : 0) + noise()),
    });
  }

  const tasks: DemoData["tasks"] = [];
  const thisWeek = weekStartOf(today, 0);
  for (const d of eachDay(addDays(thisWeek, -7), addDays(thisWeek, 13))) {
    const n = 2 + Math.floor(rand() * 3);
    for (let k = 0; k < n; k++) {
      const title = TASK_POOL[Math.floor(rand() * TASK_POOL.length)];
      if (tasks.some((t) => t.date === d && t.title === title)) continue;
      const done = d < today ? rand() < 0.72 : d === today ? k === 0 : false;
      tasks.push({ id: makeId(), date: d, title, done, sortOrder: k });
    }
  }

  const idOf = (name: string) => habits.find((h) => h.name === name)!.id;
  const g = [makeId(), makeId(), makeId(), makeId()];
  const goals: DemoData["goals"] = [
    { id: g[0], area: "health", title: "Run a half marathon", why: "To feel strong and prove I can stick with a plan.", deadline: addDays(today, 74), status: "active", manualProgress: null, sortOrder: 0 },
    { id: g[1], area: "learning", title: "Read 12 books this year", why: "Reading slows my mind down.", deadline: `${today.slice(0, 4)}-12-31`, status: "active", manualProgress: 45, sortOrder: 1 },
    { id: g[2], area: "finances", title: "Build a 3-month emergency fund", why: null, deadline: addDays(today, 40), status: "active", manualProgress: null, sortOrder: 2 },
    { id: g[3], area: "mind", title: "Meditate 50 sessions", why: "A calmer start to each day.", deadline: addDays(today, -6), status: "completed", manualProgress: null, sortOrder: 3 },
  ];
  const steps: DemoData["steps"] = [];
  const addSteps = (goalId: string, titles: string[], done: number) => titles.forEach((title, i) => steps.push({ id: makeId(), goalId, title, done: i < done, sortOrder: i }));
  addSteps(g[0], ["Run 5 km without stopping", "Run 10 km", "Run 15 km", "Race day"], 2);
  addSteps(g[2], ["Track spending for a month", "Open a savings account", "Save the first month"], 1);
  addSteps(g[3], ["10 sessions", "25 sessions", "50 sessions"], 3);
  const goalHabits = [
    { goalId: g[0], habitId: idOf("Gym") },
    { goalId: g[0], habitId: idOf("Long run") },
    { goalId: g[1], habitId: idOf("Read 10 pages") },
    { goalId: g[2], habitId: idOf("Review the monthly budget") },
    { goalId: g[3], habitId: idOf("Meditation") },
  ];

  return {
    habits,
    checkins,
    tasks,
    mindset,
    goals,
    steps,
    goalHabits,
    reflection: {
      month: addMonths(monthOf(today), -1),
      wentWell: "Reading every night became automatic, even on busy days the one-page version kept it going.",
      slipped: "Cold showers dropped off when the weather turned. Weekends were harder for waking up early.",
      change: "Lay out gym clothes the night before and keep weekend wake-up within an hour of weekdays.",
      notes: "Energy is clearly better on gym days. Worth protecting those mornings.",
    },
  };
}
