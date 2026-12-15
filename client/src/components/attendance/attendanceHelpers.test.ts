import { describe, expect, it } from "vitest";
import {
  buildAttendanceDraft,
  hasAttendanceDraftChanges,
  monthlyReportToCsv,
  shiftCalendarDate,
  summarizeAttendanceDraft,
  summarizeMonthlyReport,
} from "./attendanceHelpers";

describe("attendance helpers", () => {
  it("shifts calendar dates safely across month and leap-year boundaries", () => {
    expect(shiftCalendarDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftCalendarDate("2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftCalendarDate("2024-02-28", 1)).toBe("2024-02-29");
    expect(shiftCalendarDate("invalid", 1)).toBe("invalid");
  });

  it("builds drafts from existing records and detects unsaved modifications", () => {
    const students = [{ _id: "s1" }, { _id: "s2" }, { _id: "s3" }];
    const existing = [
      { studentId: "s1", status: "absent" as const, remark: "Fever" },
      { studentId: { _id: "s2" }, status: "late" as const, remark: "Bus delay" },
    ];
    const baseline = buildAttendanceDraft(students, existing);
    expect(baseline).toEqual({
      s1: { status: "absent", remark: "Fever" },
      s2: { status: "late", remark: "Bus delay" },
      s3: { status: "present", remark: "" },
    });

    expect(hasAttendanceDraftChanges(baseline, baseline)).toBe(false);
    const modified = {
      ...baseline,
      s3: { status: "half_day" as const, remark: "Doctor visit" },
    };
    expect(hasAttendanceDraftChanges(modified, baseline)).toBe(true);
  });

  it("summarizes daily attendance draft counts and effective rate", () => {
    const summary = summarizeAttendanceDraft({
      s1: { status: "present", remark: "" },
      s2: { status: "late", remark: "" },
      s3: { status: "half_day", remark: "" },
      s4: { status: "absent", remark: "" },
      s5: { status: "on_leave", remark: "" },
    });
    // attended = 1 + 1 + 0.5 = 2.5 / 5 = 50%
    expect(summary).toEqual({
      total: 5,
      present: 1,
      absent: 1,
      late: 1,
      halfDay: 1,
      onLeave: 1,
      attendanceRate: 50,
    });
  });

  it("summarizes monthly attendance report, flags below-75% students, and exports CSV", () => {
    const summary = summarizeMonthlyReport([
      {
        studentId: "s1",
        admissionNo: "ADM-01",
        name: "Aarav Kumar",
        attendance: ["present", "present", "present", "late"],
        counts: { present: 3, absent: 0, late: 1, halfDay: 0, onLeave: 0 },
      },
      {
        studentId: "s2",
        admissionNo: "ADM-02",
        name: "Diya Sharma",
        attendance: ["present", "absent", "absent", "half_day"],
        counts: { present: 1, absent: 2, late: 0, halfDay: 1, onLeave: 0 },
      },
    ]);

    expect(summary.sessionCount).toBe(4);
    expect(summary.lowAttendanceCount).toBe(1);
    expect(summary.rows[0].rate).toBe(100);
    expect(summary.rows[0].isLowAttendance).toBe(false);
    expect(summary.rows[1].rate).toBe(38);
    expect(summary.rows[1].isLowAttendance).toBe(true);
    expect(summary.averageRate).toBe(69);

    const csv = monthlyReportToCsv(summary.rows, 12, 2026);
    expect(csv).toContain('"Admission No","Student Name","Month"');
    expect(csv).toContain('"ADM-02","Diya Sharma","2026-12","1","2","0","1","0","38%","P","A","A","HD"');
  });
});
