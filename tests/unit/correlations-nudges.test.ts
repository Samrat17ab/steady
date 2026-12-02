import { describe, expect, it } from "vitest";
import { computeCorrelations, strengthOf } from "@/lib/domain/correlations";
import { addDays } from "@/lib/domain/dates";
import { nudgeMessage, selectNudge, type NudgeUser } from "@/lib/domain/nudges";
import type { MindsetLog } from "@/lib/domain/types";
import { fill, habit, map } from "./helpers";

const TODAY = "2026-03-31";

function scenario(didValue: number, skipValue: number, didCount: number, skipCount: number, shift = 0) {
  const h = habit({ id: "gym", name: "Gym", startDate: "2026-01-01" });
  const statuses = map({});
  const logs: MindsetLog[] = [];
  let d = addDays(TODAY, -1);
  for (let i = 0; i < didCount + skipCount; i++, d = addDays(d, -1)) {
    const did = i < didCount;
    if (did) statuses.set(d, "done");
    logs.push({ date: addDays(d, shift), energy: did ? didValue + (i % 2) : skipValue + (i % 2), focus: null, motivation: null });
  }
  return { h, maps: new Map([["gym", statuses]]), logs };
}

describe("correlations (8A)", () => {
  it("needs 5 days in each group", () => {
    const { h, maps, logs } = scenario(8, 4, 12, 4);
    const r = computeCorrelations([h], maps, logs, TODAY, "same");
    expect(r.positive).toHaveLength(0);
  });

  it("finds a strong positive effect", () => {
    const { h, maps, logs } = scenario(8, 4, 10, 10);
    const r = computeCorrelations([h], maps, logs, TODAY, "same");
    expect(r.positive[0]).toMatchObject({ habitName: "Gym", metric: "energy", strength: "Strong", didDays: 10, skippedDays: 10 });
    expect(r.positive[0].delta).toBe(4);
  });

  it("hides effects below |d| 0.3", () => {
    expect(strengthOf(0.1, 2).strength).toBeNull();
    expect(strengthOf(0.7, 2).strength).toBe("Early signal");
  });

  it("falls back to |Δ| when the pooled SD is 0", () => {
    expect(strengthOf(1.6, 0).strength).toBe("Strong");
    expect(strengthOf(1.1, 0).strength).toBe("Moderate");
    expect(strengthOf(0.6, 0).strength).toBe("Early signal");
    expect(strengthOf(0.2, 0).strength).toBeNull();
  });

  it("next-day mode shifts the metric by one day", () => {
    const { h, maps, logs } = scenario(8, 4, 10, 10, 1);
    expect(computeCorrelations([h], maps, logs, TODAY, "next").positive[0]?.delta).toBe(4);
    const same = computeCorrelations([h], maps, logs, TODAY, "same").positive[0];
    expect(same?.delta ?? 0).toBeLessThan(4);
  });

  it("stays locked under 14 logged days", () => {
    const { h, maps, logs } = scenario(8, 4, 6, 6);
    expect(computeCorrelations([h], maps, logs, TODAY, "same").unlocked).toBe(false);
  });
});

describe("nudges (8D)", () => {
  const user: NudgeUser = { timezone: "UTC", nudgeEnabled: true, nudgeTime: "20:00", nudgeMinStreak: 2, lastNudgedDate: null };
  const h = habit({ name: "Read 10 pages" });
  const maps = new Map([["h1", map(fill("2026-03-20", "2026-03-30"))]]);

  it("sends after nudgeTime, not before", () => {
    expect(selectNudge(user, [h], maps, new Date("2026-03-31T19:59:00Z"))).toBeNull();
    expect(selectNudge(user, [h], maps, new Date("2026-03-31T20:00:00Z"))?.habits[0].streak).toBe(11);
  });

  it("sends once per local day", () => {
    expect(selectNudge({ ...user, lastNudgedDate: "2026-03-31" }, [h], maps, new Date("2026-03-31T21:00:00Z"))).toBeNull();
  });

  it("respects nudgeMinStreak", () => {
    expect(selectNudge({ ...user, nudgeMinStreak: 20 }, [h], maps, new Date("2026-03-31T21:00:00Z"))).toBeNull();
  });

  it("a missed tick still sends later that evening", () => {
    expect(selectNudge(user, [h], maps, new Date("2026-03-31T23:45:00Z"))).not.toBeNull();
  });

  it("writes kind messages", () => {
    expect(nudgeMessage([{ habitId: "a", name: "Read 10 pages", streak: 12 }])).toEqual({
      title: "12-day streak at risk",
      body: "Read 10 pages isn't checked yet today. One tap keeps it going.",
    });
    expect(nudgeMessage([
      { habitId: "a", name: "Read 10 pages", streak: 5 },
      { habitId: "b", name: "Gym", streak: 4 },
      { habitId: "c", name: "Meditation", streak: 3 },
    ]).body).toBe("Read 10 pages, Gym and 1 more.");
  });
});
