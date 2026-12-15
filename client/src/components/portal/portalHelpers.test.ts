import { describe, expect, it } from "vitest";
import {
  classifyPeriodState,
  computeAttendanceHealth,
  computeFeePaymentProgress,
  getTimeOfDayGreeting,
  parseClockMinutes,
  summarizePortalResults,
} from "./portalHelpers";

describe("portal helpers", () => {
  it("parses wall-clock times and classifies live period state accurately", () => {
    expect(parseClockMinutes("09:30")).toBe(570);
    expect(parseClockMinutes("25:00")).toBeNull();

    // 10:15 AM = 615 minutes
    expect(classifyPeriodState("09:00", "09:45", 615)).toBe("completed");
    expect(classifyPeriodState("10:00", "10:45", 615)).toBe("current");
    expect(classifyPeriodState("11:00", "11:45", 615)).toBe("upcoming");
  });

  it("returns appropriate time-of-day greetings and attendance health tiers", () => {
    expect(getTimeOfDayGreeting(8)).toBe("Good morning");
    expect(getTimeOfDayGreeting(14)).toBe("Good afternoon");
    expect(getTimeOfDayGreeting(19)).toBe("Good evening");

    expect(computeAttendanceHealth(92)).toEqual({ label: "Excellent", variant: "success" });
    expect(computeAttendanceHealth(78)).toEqual({ label: "On track", variant: "warning" });
    expect(computeAttendanceHealth(64)).toEqual({ label: "Below 75% target", variant: "danger" });
    expect(computeAttendanceHealth(null)).toEqual({ label: "No data", variant: "secondary" });
  });

  it("summarizes portal results chronologically and computes fee payment progress", () => {
    const summary = summarizePortalResults([
      { _id: "r2", examName: "Term 2", percentage: 91, grade: "A+", outcome: "pass" },
      { _id: "r1", examName: "Term 1", percentage: 83, grade: "A", outcome: "pass" },
    ]);

    expect(summary.count).toBe(2);
    expect(summary.averagePercentage).toBe(87);
    expect(summary.bestPercentage).toBe(91);
    expect(summary.passCount).toBe(2);
    expect(summary.trend).toEqual([
      { label: "Term 1", percentage: 83, grade: "A" },
      { label: "Term 2", percentage: 91, grade: "A+" },
    ]);

    expect(computeFeePaymentProgress(10000, 7500)).toEqual({ percentPaid: 75, isSettled: false });
    expect(computeFeePaymentProgress(5000, 5000)).toEqual({ percentPaid: 100, isSettled: true });
    expect(computeFeePaymentProgress(0, 0)).toEqual({ percentPaid: 0, isSettled: true });
  });
});
