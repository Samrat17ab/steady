import { describe, expect, it } from "vitest";
import { bestStreak, currentStreak, dailyBestStreak, dailyCurrentStreak, formatStreak } from "@/lib/domain/streaks";
import { fill, habit, map } from "./helpers";

describe("daily streaks (R5)", () => {
  it("counts consecutive days", () => {
    expect(dailyCurrentStreak(habit(), map(fill("2026-03-01", "2026-03-05")), "2026-03-05")).toBe(5);
  });

  it("an empty today does not break the streak", () => {
    expect(dailyCurrentStreak(habit(), map(fill("2026-03-01", "2026-03-04")), "2026-03-05")).toBe(4);
  });

  it("a missed earlier day stops the walk", () => {
    const m = map({ ...fill("2026-03-01", "2026-03-02"), ...fill("2026-03-04", "2026-03-05") });
    expect(dailyCurrentStreak(habit(), m, "2026-03-05")).toBe(2);
  });

  it("skips unscheduled days for a Mon/Wed/Fri habit", () => {
    const h = habit({ scheduleDays: [1, 3, 5] });
    // 2026-03-02 Mon, 04 Wed, 06 Fri, 09 Mon
    const m = map({ "2026-03-02": "done", "2026-03-04": "done", "2026-03-06": "done", "2026-03-09": "done" });
    expect(dailyCurrentStreak(h, m, "2026-03-10")).toBe(4);
  });

  it("frozen bridges without adding", () => {
    const m = map({ "2026-03-01": "done", "2026-03-02": "done", "2026-03-03": "frozen", "2026-03-04": "done" });
    expect(dailyCurrentStreak(habit(), m, "2026-03-04")).toBe(3);
  });

  it("minimum counts as 1", () => {
    const m = map({ "2026-03-01": "done", "2026-03-02": "minimum", "2026-03-03": "done" });
    expect(dailyCurrentStreak(habit(), m, "2026-03-03")).toBe(3);
  });

  it("best streak across a gap", () => {
    const m = map({ ...fill("2026-03-01", "2026-03-06"), ...fill("2026-03-08", "2026-03-10") });
    expect(dailyBestStreak(habit(), m, "2026-03-10")).toBe(6);
    expect(dailyCurrentStreak(habit(), m, "2026-03-10")).toBe(3);
  });

  it("respects a habit created mid-month", () => {
    const h = habit({ startDate: "2026-03-15" });
    const m = map(fill("2026-03-10", "2026-03-17"));
    expect(dailyCurrentStreak(h, m, "2026-03-17")).toBe(3);
    expect(dailyBestStreak(h, m, "2026-03-17")).toBe(3);
  });
});

describe("period streaks (R5)", () => {
  it("weekly streak counts met weeks and the current week never breaks it", () => {
    const h = habit({ rhythm: "weekly", targetCount: 2, scheduleDays: [] });
    // Sunday weeks: Mar 1–7, Mar 8–14, Mar 15–21 (current)
    const m = map({ "2026-03-02": "done", "2026-03-04": "minimum", "2026-03-09": "done", "2026-03-10": "done" });
    expect(currentStreak(h, m, "2026-03-16", 0)).toBe(2);
    m.set("2026-03-16", "done");
    m.set("2026-03-17", "done");
    expect(currentStreak(h, m, "2026-03-17", 0)).toBe(3);
  });

  it("an unmet earlier week stops the streak", () => {
    const h = habit({ rhythm: "weekly", targetCount: 1, scheduleDays: [] });
    const m = map({ "2026-03-02": "done", "2026-03-16": "done" });
    expect(currentStreak(h, m, "2026-03-17", 0)).toBe(1);
    expect(bestStreak(h, m, "2026-03-17", 0)).toBe(1);
  });

  it("handles a week spanning two months", () => {
    const h = habit({ rhythm: "weekly", targetCount: 2, scheduleDays: [] });
    // Week Mar 29 – Apr 4 2026 (Sunday start)
    const m = map({ "2026-03-30": "done", "2026-04-02": "done", "2026-04-06": "done", "2026-04-07": "done" });
    expect(currentStreak(h, m, "2026-04-08", 0)).toBe(2);
  });

  it("monthly streaks", () => {
    const h = habit({ rhythm: "monthly", targetCount: 1, scheduleDays: [] });
    const m = map({ "2026-01-10": "done", "2026-02-03": "done" });
    expect(currentStreak(h, m, "2026-03-05", 0)).toBe(2);
    expect(formatStreak(h, 2)).toBe("2m");
  });
});
