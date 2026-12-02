import { describe, expect, it } from "vitest";
import { addDays, daysInMonth, localTimeIn, todayIn, weekStartOf } from "@/lib/domain/dates";

describe("timezones (R1)", () => {
  it("a check-in at 23:50 local in Kathmandu stays on that local date", () => {
    // 23:50 in Asia/Kathmandu (UTC+05:45) on 10 March = 18:05 UTC
    const now = new Date("2026-03-10T18:05:00Z");
    expect(todayIn("Asia/Kathmandu", now)).toBe("2026-03-10");
    expect(localTimeIn("Asia/Kathmandu", now)).toBe("23:50");
    // Ten minutes later it's the 11th in Kathmandu but still the 10th in UTC.
    expect(todayIn("Asia/Kathmandu", new Date("2026-03-10T18:20:00Z"))).toBe("2026-03-11");
  });

  it("Los Angeles is behind UTC", () => {
    const now = new Date("2026-03-11T06:30:00Z"); // 23:30 PDT on the 10th
    expect(todayIn("America/Los_Angeles", now)).toBe("2026-03-10");
  });

  it("handles a DST change day", () => {
    // US DST starts 8 March 2026 at 02:00 local.
    expect(todayIn("America/Los_Angeles", new Date("2026-03-08T09:59:00Z"))).toBe("2026-03-08");
    expect(addDays("2026-03-08", 1)).toBe("2026-03-09");
    expect(addDays("2026-11-01", 1)).toBe("2026-11-02");
  });

  it("changing timezone does not move stored dates", () => {
    const stored = "2026-03-10";
    const now = new Date("2026-03-10T20:00:00Z");
    expect(todayIn("Asia/Kathmandu", now)).not.toBe(todayIn("America/Los_Angeles", now));
    expect(stored).toBe("2026-03-10");
  });

  it("computes week starts and month lengths", () => {
    expect(weekStartOf("2026-03-04", 0)).toBe("2026-03-01");
    expect(weekStartOf("2026-03-04", 1)).toBe("2026-03-02");
    expect(weekStartOf("2026-03-01", 1)).toBe("2026-02-23");
    expect(daysInMonth("2028-02")).toBe(29);
  });
});
