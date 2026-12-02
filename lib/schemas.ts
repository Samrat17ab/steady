import { z } from "zod";
import { AREA_KEYS, HABIT_COLOR_KEYS } from "./config";
import { isValidDate, isValidTimezone } from "./domain/dates";

// Zod schemas shared by the forms and the API handlers.

export const dateSchema = z.string().refine(isValidDate, "Use a valid date.");
export const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM.");
export const timezoneSchema = z.string().min(1).max(64).refine(isValidTimezone, "Choose a valid timezone.");
const score = z.number().int().min(1).max(10).nullable();

export const signupSchema = z.object({
  username: z.string().min(3).max(20),
  password: z.string().min(10).max(128),
  displayName: z.string().trim().max(40).optional().nullable(),
  timezone: timezoneSchema,
});

export const loginSchema = z.object({
  username: z.string().min(1).max(40),
  password: z.string().min(1).max(200),
  remember: z.boolean().optional(),
});

export const recoverSchema = z.object({
  username: z.string().min(1).max(40),
  recoveryKey: z.string().min(10).max(60),
  newPassword: z.string().min(10).max(128),
});

export const habitInput = z
  .object({
    name: z.string().trim().min(1, "Give the habit a name.").max(40),
    color: z.enum(HABIT_COLOR_KEYS as [string, ...string[]]),
    rhythm: z.enum(["daily", "weekly", "monthly"]),
    scheduleDays: z.array(z.number().int().min(0).max(6)).min(1, "Pick at least one day.").max(7).default([0, 1, 2, 3, 4, 5, 6]),
    targetCount: z.number().int().min(1).max(31).default(1),
    minimumVersion: z.string().trim().max(60).nullable().optional(),
    startDate: dateSchema,
    goalIds: z.array(z.string().uuid()).max(20).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.rhythm === "daily" && v.targetCount !== 1) ctx.addIssue({ code: "custom", path: ["targetCount"], message: "Daily habits have a target of 1." });
    if (v.rhythm === "weekly" && v.targetCount > 7) ctx.addIssue({ code: "custom", path: ["targetCount"], message: "Use 1–7 times per week." });
  });
export type HabitInput = z.infer<typeof habitInput>;

export const checkinInput = z.object({
  habitId: z.string().uuid(),
  date: dateSchema,
  status: z.enum(["done", "minimum", "frozen"]).nullable(),
});

export const taskCreate = z.object({ date: dateSchema, title: z.string().trim().min(1).max(120) });
export const taskPatch = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  done: z.boolean().optional(),
  date: dateSchema.optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
});
export const reorderInput = z.object({ ids: z.array(z.string().uuid()).min(1).max(200), date: dateSchema.optional() });

export const mindsetInput = z.object({ date: dateSchema, energy: score.optional(), focus: score.optional(), motivation: score.optional() });

export const goalInput = z.object({
  area: z.enum(AREA_KEYS as [string, ...string[]]),
  title: z.string().trim().min(1).max(80),
  why: z.string().trim().max(280).nullable().optional(),
  deadline: dateSchema.nullable().optional(),
  manualProgress: z.number().int().min(0).max(100).nullable().optional(),
  steps: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  habitIds: z.array(z.string().uuid()).max(30).optional(),
});
export const goalPatch = z.object({
  area: z.enum(AREA_KEYS as [string, ...string[]]).optional(),
  title: z.string().trim().min(1).max(80).optional(),
  why: z.string().trim().max(280).nullable().optional(),
  deadline: dateSchema.nullable().optional(),
  manualProgress: z.number().int().min(0).max(100).nullable().optional(),
  status: z.enum(["active", "completed", "archived"]).optional(),
  habitIds: z.array(z.string().uuid()).max(30).optional(),
});
export const stepInput = z.object({ title: z.string().trim().min(1).max(80) });
export const stepPatch = z.object({ title: z.string().trim().min(1).max(80).optional(), done: z.boolean().optional() });

export const reflectionInput = z.object({
  wentWell: z.string().max(2000).default(""),
  slipped: z.string().max(2000).default(""),
  change: z.string().max(2000).default(""),
  notes: z.string().max(2000).default(""),
});

export const mePatch = z.object({
  displayName: z.string().trim().max(40).nullable().optional(),
  timezone: timezoneSchema.optional(),
  weekStart: z.union([z.literal(0), z.literal(1)]).optional(),
  autoFreeze: z.boolean().optional(),
  nudgeEnabled: z.boolean().optional(),
  nudgeTime: z.string().regex(/^([01]\d|2[0-3]):(00|30)$/).optional(),
  nudgeMinStreak: z.number().int().min(1).max(365).optional(),
  onboarded: z.boolean().optional(),
});

export const passwordChange = z.object({ currentPassword: z.string().min(1).max(200), newPassword: z.string().min(10).max(128) });
export const passwordConfirm = z.object({ password: z.string().min(1).max(200) });
export const deleteAccount = z.object({ password: z.string().min(1).max(200), username: z.string().min(1).max(40) });
export const pushSubscription = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }),
});
export const tokenCreate = z.object({ name: z.string().trim().min(1).max(40) });
