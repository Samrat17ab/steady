import { describe, expect, it } from "vitest";
import { canFreeze, freezeState, reconcileFreezes } from "@/lib/domain/freezes";
import { dailyCurrentStreak } from "@/lib/domain/streaks";
import { fill, habit, map } from "./helpers";

describe("freeze eligibility (R6)", () => {
  it("is not eligible when the prior streak is below 2", () => {
    const m = map({ "2026-03-02": "done" });
    expect(canFreeze(habit(), m, "2026-03-03", "2026-03-05", 0, { manual: false }).ok).toBe(false);
  });

  it("is eligible with a streak of 2", () => {
    const m = map(fill("2026-03-01", "2026-03-02"));
    expect(canFreeze(habit(), m, "2026-03-03", "2026-03-05", 0, { manual: false }).ok).toBe(true);
  });

  it("allows only one freeze per habit per week", () => {
    const m = map({ ...fill("2026-03-01", "2026-03-02"), "2026-03-03": "frozen", "2026-03-04": "done" });
    const r = canFreeze(habit(), m, "2026-03-05", "2026-03-06", 0, { manual: false });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/Freeze used this week/);
  });

  it("week boundary depends on week start", () => {
    // 2026-03-07 is Saturday, 2026-03-08 is Sunday.
    const m = map({ ...fill("2026-03-01", "2026-03-05"), "2026-03-06": "frozen", "2026-03-07": "done" });
    // Sunday start: Mar 8 begins a new week, so a freeze is available.
    expect(canFreeze(habit(), m, "2026-03-08", "2026-03-09", 0, { manual: false }).ok).toBe(true);
    // Monday start: Mar 2–8 is one week and already has the Mar 6 freeze.
    expect(canFreeze(habit(), m, "2026-03-08", "2026-03-09", 1, { manual: false }).ok).toBe(false);
  });

  it("today can only be frozen by hand", () => {
    const m = map(fill("2026-03-01", "2026-03-04"));
    expect(canFreeze(habit(), m, "2026-03-05", "2026-03-05", 0, { manual: false }).ok).toBe(false);
    expect(canFreeze(habit(), m, "2026-03-05", "2026-03-05", 0, { manual: true }).ok).toBe(true);
  });

  it("reports freeze state", () => {
    expect(freezeState(habit(), map({ "2026-03-03": "frozen" }), "2026-03-05", 0).label).toBe("Freeze used on Tue");
    expect(freezeState(habit(), map({}), "2026-03-05", 0).available).toBe(true);
  });
});

describe("reconcileFreezes (R6)", () => {
  it("freezes an eligible missed day and is idempotent", () => {
    const h = habit({ startDate: "2026-03-01" });
    const m = map({ ...fill("2026-03-01", "2026-03-03"), "2026-03-05": "done" });
    const first = reconcileFreezes(h, m, "2026-03-06", 0);
    expect(first.freeze).toEqual(["2026-03-04"]);
    expect(first.reconciledThrough).toBe("2026-03-05");
    for (const d of first.freeze) m.set(d, "frozen");
    const again = reconcileFreezes({ ...h, freezeReconciledThrough: first.reconciledThrough }, m, "2026-03-06", 0);
    expect(again.freeze).toEqual([]);
    const fromScratch = reconcileFreezes(h, m, "2026-03-06", 0);
    expect(fromScratch.freeze).toEqual([]);
    expect(dailyCurrentStreak(h, m, "2026-03-06")).toBe(4);
  });

  it("never freezes twice in one week", () => {
    const h = habit({ startDate: "2026-03-01" });
    const m = map({ ...fill("2026-03-01", "2026-03-02"), "2026-03-04": "done", "2026-03-06": "done" });
    const r = reconcileFreezes(h, m, "2026-03-07", 0);
    expect(r.freeze).toEqual(["2026-03-03"]);
  });

  it("backfilling done over a frozen day returns the token", () => {
    const m = map({ ...fill("2026-03-01", "2026-03-02"), "2026-03-03": "frozen" });
    expect(freezeState(habit(), m, "2026-03-04", 0).available).toBe(false);
    m.set("2026-03-03", "done");
    expect(freezeState(habit(), m, "2026-03-04", 0).available).toBe(true);
  });
});
