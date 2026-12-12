import { describe, expect, it } from "vitest";
import {
  addMinutesToTime,
  computeDurationMinutes,
  findLiveFormConflicts,
  getSubjectTint,
  groupAndAnalyzeTimetable,
  timetableToCsv,
  type TimetablePeriodItem,
} from "./timetableHelpers";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

describe("timetable studio helpers", () => {
  it("computes durations and quick duration end times", () => {
    expect(computeDurationMinutes("09:00", "09:45")).toBe(45);
    expect(computeDurationMinutes("10:00", "09:30")).toBe(0);
    expect(addMinutesToTime("09:00", 45)).toBe("09:45");
    expect(addMinutesToTime("09:45", 45)).toBe("10:30");
  });

  it("groups entries sorted by time, computes teacher workload, and catches overlaps even when unsorted", () => {
    const entries: TimetablePeriodItem[] = [
      {
        _id: "p2",
        academicYearId: "ay1",
        dayOfWeek: 1,
        startTime: "09:15",
        endTime: "10:00",
        periodLabel: "Period 1",
        subjectId: { _id: "s2", name: "Physics" },
        classId: { _id: "c2", displayName: "Class 9" },
        teacherId: { _id: "t1", firstName: "Asha", lastName: "Rao" },
        roomNumber: "102",
      },
      {
        _id: "p1",
        academicYearId: "ay1",
        dayOfWeek: 1,
        startTime: "09:00",
        endTime: "09:45",
        periodLabel: "Period 1",
        subjectId: { _id: "s1", name: "Mathematics" },
        classId: { _id: "c1", displayName: "Class 8" },
        teacherId: { _id: "t1", firstName: "Asha", lastName: "Rao" },
        roomNumber: "101",
      },
    ];

    const summary = groupAndAnalyzeTimetable(DAYS, entries);
    expect(summary.grouped[0].entries.map((e) => e._id)).toEqual(["p1", "p2"]);
    expect(summary.conflictCount).toBe(2);
    expect(summary.totalMinutes).toBe(90);
    expect(summary.uniqueRooms).toBe(2);
    expect(summary.teacherLoads).toEqual([
      { teacherId: "t1", teacherName: "Asha Rao", periods: 2, minutes: 90 },
    ]);
  });

  it("detects live form clashes and ignores the record currently being edited", () => {
    const existing: TimetablePeriodItem[] = [
      {
        _id: "p1",
        academicYearId: "ay1",
        dayOfWeek: 2,
        startTime: "10:00",
        endTime: "10:45",
        subjectId: { _id: "s1", name: "Science" },
        classId: { _id: "c1", displayName: "Class 8" },
        sectionId: { _id: "sec1", name: "A" },
        teacherId: { _id: "t1", firstName: "Rohan" },
        roomNumber: "Lab-1",
      },
    ];

    const conflicts = findLiveFormConflicts(existing, {
      academicYearId: "ay1",
      dayOfWeek: 2,
      startTime: "10:15",
      endTime: "11:00",
      classId: "c1",
      sectionId: "sec1",
      teacherId: "t1",
      roomNumber: "lab-1",
    });
    expect(conflicts).toHaveLength(3);

    const selfEdit = findLiveFormConflicts(existing, {
      editingId: "p1",
      academicYearId: "ay1",
      dayOfWeek: 2,
      startTime: "10:00",
      endTime: "10:45",
      classId: "c1",
      sectionId: "sec1",
      teacherId: "t1",
      roomNumber: "Lab-1",
    });
    expect(selfEdit).toEqual([]);
  });

  it("generates deterministic subject tints and valid CSV output", () => {
    expect(getSubjectTint("Mathematics")).toEqual(getSubjectTint("Mathematics"));
    const csv = timetableToCsv(DAYS, [
      {
        _id: "1",
        dayOfWeek: 1,
        periodLabel: "Period 1",
        startTime: "09:00",
        endTime: "09:45",
        classId: { displayName: "Class 8" },
        sectionId: { name: "A" },
        subjectId: { name: 'Art & "Craft"' },
        teacherId: { firstName: "Meera", lastName: "Sen" },
        roomNumber: "204",
      },
    ]);
    expect(csv).toContain('"Monday","Period 1","09:00","09:45","Class 8","A","Art & ""Craft""","Meera Sen","204"');
  });
});
