import { describe, expect, it } from "vitest";
import {
  buildAnalyticsCsv,
  computeStudentTeacherRatio,
  summarizeAcademics,
  summarizeAnalyticsMetrics,
  summarizeDashboardCharts,
  summarizeTeachers,
  teachersToCsv,
} from "./adminCoreHelpers";

describe("admin core helpers", () => {
  it("computes student-to-teacher ratios safely", () => {
    expect(computeStudentTeacherRatio(360, 20)).toBe("18:1");
    expect(computeStudentTeacherRatio(155, 10)).toBe("15.5:1");
    expect(computeStudentTeacherRatio(0, 10)).toBe("—");
    expect(computeStudentTeacherRatio(100, 0)).toBe("—");
  });

  it("summarizes dashboard 7-day attendance, 30-day collections, and fee exposure", () => {
    const res = summarizeDashboardCharts(
      [
        { date: "2026-12-14", present: 90, total: 100, rate: 90 },
        { date: "2026-12-15", present: 0, total: 0, rate: 0 },
        { date: "2026-12-16", present: 95, total: 100, rate: 95 },
      ],
      [
        { date: "2026-12-14", total: 12000 },
        { date: "2026-12-15", total: 0 },
        { date: "2026-12-16", total: 18000 },
      ],
      [
        { _id: "paid", count: 10, total: 0 },
        { _id: "overdue", count: 4, total: 25000 },
        { _id: "partial", count: 2, total: 5000 },
      ],
    );

    expect(res.avgAttendanceRate).toBe(92.5);
    expect(res.recordedDaysCount).toBe(2);
    expect(res.totalMonthCollection).toBe(30000);
    expect(res.activeCollectionDays).toBe(2);
    expect(res.avgDailyCollection).toBe(10000);
    expect(res.peakCollectionDay).toEqual({ date: "2026-12-16", total: 18000 });
    expect(res.totalFeeRows).toBe(16);
    expect(res.totalOutstandingExposure).toBe(30000);
  });

  it("summarizes analytics dataset metrics and exports CSV", () => {
    const metrics = summarizeAnalyticsMetrics({
      snapshot: {
        activeStudents: 250,
        activeTeachers: 12,
        feeDue: 500000,
        feePaid: 375000,
      },
      trends: [
        { date: "2026-12-15", attendanceRate: 88, collection: 20000 },
        { date: "2026-12-16", attendanceRate: 92, collection: 40000 },
      ],
      dataQuality: {
        activeStudentsMissingClass: 1,
        activeStudentsMissingSection: 2,
        attendanceRecordsWithDuplicateStudents: 0,
      },
    });

    expect(metrics.feeCollectionRate).toBe(75);
    expect(metrics.studentTeacherRatio).toBe("20.8:1");
    expect(metrics.avgDailyCollection).toBe(30000);
    expect(metrics.peakCollection).toEqual({ date: "2026-12-16", collection: 40000 });
    expect(metrics.qualityIssues).toBe(3);

    const csv = buildAnalyticsCsv([{ date: "2026-12-16", attendanceRate: 92, collection: 40000 }]);
    expect(csv).toBe('"Date","Attendance Rate (%)","Collection (INR)"\n"2026-12-16","92","40000"');
  });

  it("summarizes faculty metrics, exports CSV, and aggregates academic structure", () => {
    const teachers = [
      {
        _id: "t1",
        employeeId: "EMP01",
        firstName: "Priya",
        lastName: "Verma",
        email: "priya@school.edu",
        experience: 6,
        salary: 45000,
        status: "active",
        subjects: [{ _id: "s1", name: "Maths", code: "MTH" }],
        classTeacherOf: [{ _id: "c1", displayName: "Class 10" }],
      },
      {
        _id: "t2",
        employeeId: "EMP02",
        firstName: "Rohan",
        lastName: "Das",
        email: "rohan@school.edu",
        experience: 4,
        salary: 35000,
        status: "active",
        subjects: [],
        classTeacherOf: [],
      },
    ];

    expect(summarizeTeachers(teachers)).toEqual({
      count: 2,
      totalPayroll: 80000,
      avgExperience: 5,
      classTeachersCount: 1,
      unassignedSubjectsCount: 1,
    });
    expect(teachersToCsv(teachers)).toContain('"EMP01","Priya Verma","priya@school.edu"');

    const acad = summarizeAcademics(
      [
        { _id: "c1", name: "10", displayName: "Class 10", capacity: 40, classTeacherId: "t1", sectionIds: ["sec1", "sec2"] },
        { _id: "c2", name: "9", displayName: "Class 9", capacity: 35, classTeacherId: null, sectionIds: [] },
      ],
      [
        { _id: "sec1", name: "A", capacity: 40, classId: { _id: "c1", displayName: "Class 10" } },
        { _id: "sec2", name: "B", capacity: 40, classId: { _id: "c1", displayName: "Class 10" } },
      ],
      [
        { _id: "sub1", name: "Physics", code: "PHY", teacherId: null, classIds: ["c1"] },
      ],
    );

    expect(acad.totalSeats).toBe(80);
    expect(acad.classesWithoutTeacher).toBe(1);
    expect(acad.subjectsWithoutTeacher).toBe(1);
    expect(acad.classCapacityChart).toEqual([
      { name: "Class 10", seats: 80, sections: 2 },
      { name: "Class 9", seats: 35, sections: 0 },
    ]);
  });
});
