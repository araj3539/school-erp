import { describe, expect, it } from "vitest";
import {
  buildCsvDocument,
  computeAttendanceReportSummary,
  computeFeeReportSummary,
  getPresetDateRange,
} from "./reportHelpers";

describe("reports analytics helpers", () => {
  it("computes attendance summary and chronological daily series", () => {
    const summary = computeAttendanceReportSummary([
      {
        _id: "a2",
        date: "2026-12-15T00:00:00.000Z",
        records: [{ status: "present" }, { status: "absent" }],
      },
      {
        _id: "a1",
        date: "2026-12-14T00:00:00.000Z",
        records: [{ status: "present" }, { status: "late" }, { status: "half_day" }, { status: "on_leave" }],
      },
    ]);

    expect(summary.total).toBe(6);
    expect(summary.present).toBe(2);
    expect(summary.absent).toBe(1);
    expect(summary.late).toBe(1);
    expect(summary.halfDay).toBe(1);
    expect(summary.onLeave).toBe(1);
    // attended = 2 + 1 + 0.5 = 3.5 / 6 = 58%
    expect(summary.rate).toBe(58);
    expect(summary.dailySeries.map((d) => d.fullDate)).toEqual(["2026-12-14", "2026-12-15"]);
  });

  it("computes fee report summary, collection rate, and status breakdown", () => {
    const summary = computeFeeReportSummary([
      { _id: "f1", totalDue: 10000, paidAmount: 10000, balance: 0, status: "paid" },
      { _id: "f2", totalDue: 5000, paidAmount: 2000, balance: 3000, status: "partial" },
      { _id: "f3", totalDue: 5000, paidAmount: 0, balance: 5000, status: "overdue" },
    ]);

    expect(summary.totalDue).toBe(20000);
    expect(summary.paid).toBe(12000);
    expect(summary.balance).toBe(8000);
    expect(summary.collectionRate).toBe(60);
    expect(summary.statusCounts.paid).toBe(1);
    expect(summary.statusCounts.partial).toBe(1);
    expect(summary.statusCounts.overdue).toBe(1);
  });

  it("generates preset date ranges and RFC-safe CSV documents", () => {
    expect(getPresetDateRange("7d", "2026-12-16")).toEqual({ start: "2026-12-10", end: "2026-12-16" });
    expect(getPresetDateRange("month", "2026-12-16")).toEqual({ start: "2026-12-01", end: "2026-12-16" });

    const csv = buildCsvDocument(["Name", "Note"], [['Aarav "Ace"', "Paid"]]);
    expect(csv).toBe('"Name","Note"\n"Aarav ""Ace""","Paid"');
  });
});
