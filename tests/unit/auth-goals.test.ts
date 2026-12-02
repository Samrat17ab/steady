import { describe, expect, it } from "vitest";
import { formatRecoveryKey, passwordProblem, safeNext, usernameProblem } from "@/lib/domain/auth-rules";
import { areaProgress, deadlineLabel, deadlineState, goalProgress } from "@/lib/domain/goals";
import { dayProgress, weekProgress } from "@/lib/domain/tasks";
import { lockoutState, sessionExpiry, shouldExtend } from "@/server/auth-logic";

describe("auth helpers", () => {
  it("validates usernames and reserved names", () => {
    expect(usernameProblem("ab")).toMatch(/3–20/);
    expect(usernameProblem("Has Space")).toMatch(/lowercase/);
    expect(usernameProblem("admin")).toMatch(/reserved/);
    expect(usernameProblem("demo_abc")).toMatch(/reserved/);
    expect(usernameProblem("samrat_17")).toBeNull();
  });

  it("validates passwords", () => {
    expect(passwordProblem("short", "sam")).toMatch(/10/);
    expect(passwordProblem("samrat-is-great-2026", "samrat")).toMatch(/username/);
    expect(passwordProblem("aaaaaaaaaaaa", "x")).toMatch(/repetitive/);
    expect(passwordProblem("blue-river-stone-42", "samrat")).toBeNull();
  });

  it("formats recovery keys and sanitises next", () => {
    expect(formatRecoveryKey("ABCDEFGHIJKLMNOPQRSTUVWX")).toBe("ABCD-EFGH-IJKL-MNOP-QRST-UVWX");
    expect(safeNext("//evil.com")).toBe("/steady/today");
    expect(safeNext("https://evil.com")).toBe("/steady/today");
    expect(safeNext("/elsewhere")).toBe("/steady/today");
    expect(safeNext("/steady/habits?view=weekly")).toBe("/steady/habits?view=weekly");
  });

  it("locks out after 5 failures within 15 minutes", () => {
    const now = Date.parse("2026-03-01T12:00:00Z");
    const fails = [1, 2, 3, 4, 5].map((m) => now - m * 60_000);
    const s = lockoutState(fails, 5, now);
    expect(s.blocked).toBe(true);
    expect(s.retryMinutes).toBe(10);
    expect(lockoutState(fails.slice(0, 4), 5, now).blocked).toBe(false);
    expect(lockoutState(fails.map((t) => t - 20 * 60_000), 5, now).blocked).toBe(false);
  });

  it("session expiry and sliding extension", () => {
    const now = Date.parse("2026-03-01T00:00:00Z");
    expect(sessionExpiry(true, now) - now).toBe(30 * 86_400_000);
    expect(sessionExpiry(false, now) - now).toBe(12 * 3_600_000);
    expect(shouldExtend(now - 3_600_000, now)).toBe(false);
    expect(shouldExtend(now - 25 * 3_600_000, now)).toBe(true);
  });
});

describe("goals and tasks (R9, R11)", () => {
  it("computes goal progress from steps or manual value", () => {
    expect(goalProgress({ steps: [{ done: true }, { done: false }], manualProgress: 90 })).toBe(50);
    expect(goalProgress({ steps: [], manualProgress: null })).toBe(0);
  });

  it("labels deadlines", () => {
    expect(deadlineLabel(deadlineState({ deadline: "2026-03-13", status: "active" }, "2026-03-01"))).toBe("12 days left");
    expect(deadlineLabel(deadlineState({ deadline: "2026-03-01", status: "active" }, "2026-03-01"))).toBe("Due today");
    expect(deadlineLabel(deadlineState({ deadline: "2026-02-26", status: "active" }, "2026-03-01"))).toBe("Overdue by 3 days");
  });

  it("area progress is null without goals", () => {
    const g = { id: "1", area: "health", status: "active" as const, deadline: null, manualProgress: 40, steps: [] };
    expect(areaProgress([g], "health")).toBe(40);
    expect(areaProgress([g], "fun")).toBeNull();
  });

  it("task progress", () => {
    const tasks = [
      { date: "2026-03-01", done: true },
      { date: "2026-03-01", done: false },
      { date: "2026-03-03", done: true },
    ];
    expect(dayProgress(tasks, "2026-03-01").percent).toBe(50);
    expect(dayProgress(tasks, "2026-03-02").percent).toBe(0);
    expect(weekProgress(tasks, "2026-03-01")).toEqual({ done: 2, total: 3, percent: 67 });
  });
});
