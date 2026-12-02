import { describe, expect, it } from "vitest";
import { completionPercent, dayScore, formatPercent } from "@/lib/domain/completion";
import { todayList, todayProgress } from "@/lib/domain/targets";
import { fill, habit, map } from "./helpers";

describe("completion % (R4)", () => {
  it("excludes frozen days", () => {
    const m = map({ "2026-03-01": "done", "2026-03-02": "frozen", "2026-03-03": "done" });
    expect(completionPercent(habit(), m, "2026-03-01", "2026-03-03", "2026-03-04", 0)).toBe(100);
  });

  it("counts minimum as 0.5", () => {
    const m = map({ "2026-03-01": "done", "2026-03-02": "minimum" });
    expect(completionPercent(habit(), m, "2026-03-01", "2026-03-02", "2026-03-03", 0)).toBe(75);
  });

  it("excludes today until it has a check-in", () => {
    const m = map({ "2026-03-01": "done" });
    expect(completionPercent(habit(), m, "2026-03-01", "2026-03-31", "2026-03-02", 0)).toBe(100);
    m.set("2026-03-02", "minimum");
    expect(completionPercent(habit(), m, "2026-03-01", "2026-03-31", "2026-03-02", 0)).toBe(75);
  });

  it("respects startDate", () => {
    const h = habit({ startDate: "2026-03-10" });
    expect(completionPercent(h, map(fill("2026-03-10", "2026-03-11")), "2026-03-01", "2026-03-31", "2026-03-12", 0)).toBe(100);
  });

  it("returns null (—) when the denominator is 0", () => {
    const p = completionPercent(habit({ startDate: "2026-03-10" }), map({}), "2026-03-01", "2026-03-09", "2026-03-12", 0);
    expect(p).toBeNull();
    expect(formatPercent(p)).toBe("—");
  });

  it("averages weekly periods and skips the unmet current period", () => {
    const h = habit({ rhythm: "weekly", targetCount: 2, scheduleDays: [] });
    // Weeks (Sun start) Mar 1–7: 2 done (1.0); Mar 8–14: 1 minimum (0.25); Mar 15–21 current: 1 done (unmet, skipped)
    const m = map({ "2026-03-02": "done", "2026-03-03": "done", "2026-03-09": "minimum", "2026-03-16": "done" });
    expect(completionPercent(h, m, "2026-03-01", "2026-03-31", "2026-03-17", 0)).toBe(63);
  });

  it("day scores ignore weekly and monthly habits", () => {
    const d = habit({ id: "d" });
    const w = habit({ id: "w", rhythm: "weekly", targetCount: 1, scheduleDays: [] });
    const maps = new Map([["d", map({ "2026-03-02": "done" })], ["w", map({})]]);
    expect(dayScore([d, w], maps, "2026-03-02")).toBe(100);
  });

  it("day score excludes frozen habits and is null with nothing due", () => {
    const a = habit({ id: "a" });
    const b = habit({ id: "b" });
    const maps = new Map([["a", map({ "2026-03-02": "frozen" })], ["b", map({ "2026-03-02": "minimum" })]]);
    expect(dayScore([a, b], maps, "2026-03-02")).toBe(50);
    expect(dayScore([habit({ startDate: "2026-04-01" })], new Map(), "2026-03-02")).toBeNull();
  });
});

describe("today list (R8)", () => {
  it("includes due daily habits and unmet weekly habits, unchecked first", () => {
    const a = habit({ id: "a", sortOrder: 0 });
    const b = habit({ id: "b", sortOrder: 1 });
    const w = habit({ id: "w", sortOrder: 2, rhythm: "weekly", targetCount: 1, scheduleDays: [] });
    const met = habit({ id: "m", sortOrder: 3, rhythm: "weekly", targetCount: 1, scheduleDays: [] });
    const maps = new Map([["a", map({ "2026-03-04": "done" })], ["m", map({ "2026-03-02": "done" })]]);
    const items = todayList([a, b, w, met], maps, "2026-03-04", 0);
    expect(items.map((i) => i.habit.id)).toEqual(["b", "w", "a"]);
    expect(todayProgress(items)).toEqual({ done: 1, total: 3, percent: 33 });
  });
});
