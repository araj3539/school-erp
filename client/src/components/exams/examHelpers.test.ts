import { describe, expect, it } from "vitest";
import {
  computeExamAnalytics,
  DEFAULT_GRADE_RULES,
  evaluateStudentMarks,
  examResultsToCsv,
} from "./examHelpers";

describe("exam gradebook and analytics helpers", () => {
  const subjects = [
    { subjectId: { _id: "math", name: "Mathematics", code: "MTH" }, maxMarks: 100, passMarks: 35 },
    { subjectId: { _id: "sci", name: "Science", code: "SCI" }, maxMarks: 100, passMarks: 35 },
  ];

  it("evaluates student marks accurately including pass, fail, absent, and out-of-range errors", () => {
    const passEval = evaluateStudentMarks(
      subjects,
      {
        math: { value: "92", absent: false },
        sci: { value: "88", absent: false },
      },
      DEFAULT_GRADE_RULES,
    );
    expect(passEval.complete).toBe(true);
    expect(passEval.obtainedMarks).toBe(180);
    expect(passEval.totalMarks).toBe(200);
    expect(passEval.percentage).toBe(90);
    expect(passEval.grade).toBe("A+");
    expect(passEval.result).toBe("pass");

    const absentFail = evaluateStudentMarks(
      subjects,
      {
        math: { value: "95", absent: false },
        sci: { value: "0", absent: true },
      },
      DEFAULT_GRADE_RULES,
    );
    expect(absentFail.complete).toBe(true);
    expect(absentFail.result).toBe("fail");
    expect(absentFail.percentage).toBe(47.5);

    const overflow = evaluateStudentMarks(
      subjects,
      {
        math: { value: "120", absent: false },
        sci: { value: "70", absent: false },
      },
      DEFAULT_GRADE_RULES,
    );
    expect(overflow.valid).toBe(false);
    expect(overflow.complete).toBe(false);
    expect(overflow.errors).toEqual(["Mathematics: cannot exceed 100"]);
  });

  it("computes class analytics, tied rankings, grade distribution, subject averages, and CSV", () => {
    const analytics = computeExamAnalytics(
      [
        {
          _id: "r1",
          studentId: { _id: "s1", firstName: "Riya", lastName: "Verma", admissionNo: "A-101" },
          obtainedMarks: 184,
          totalMarks: 200,
          percentage: 92,
          grade: "A+",
          result: "pass",
          marks: [
            { subjectId: "math", value: 94, absent: false },
            { subjectId: "sci", value: 90, absent: false },
          ],
        },
        {
          _id: "r2",
          studentId: { _id: "s2", firstName: "Kabir", lastName: "Singh", admissionNo: "A-102" },
          obtainedMarks: 184,
          totalMarks: 200,
          percentage: 92,
          grade: "A+",
          result: "pass",
          marks: [
            { subjectId: "math", value: 90, absent: false },
            { subjectId: "sci", value: 94, absent: false },
          ],
        },
        {
          _id: "r3",
          studentId: { _id: "s3", firstName: "Aman", lastName: "Raj", admissionNo: "A-103" },
          obtainedMarks: 90,
          totalMarks: 200,
          percentage: 45,
          grade: "E",
          result: "fail",
          marks: [
            { subjectId: "math", value: 60, absent: false },
            { subjectId: "sci", value: 30, absent: false },
          ],
        },
      ],
      subjects,
    );

    expect(analytics.evaluatedCount).toBe(3);
    expect(analytics.passCount).toBe(2);
    expect(analytics.failCount).toBe(1);
    expect(analytics.passRate).toBe(67);
    expect(analytics.rankedResults.map((r) => r.rank)).toEqual([1, 1, 3]);
    expect(analytics.topper?.studentName).toBe("Riya Verma");
    expect(analytics.gradeDistribution).toEqual([
      { grade: "A+", count: 2 },
      { grade: "E", count: 1 },
    ]);
    expect(analytics.subjectAverages[0].average).toBe(81.3);
    expect(analytics.subjectAverages[1].passRate).toBe(67);

    const csv = examResultsToCsv("Mid Term", analytics.rankedResults, subjects);
    expect(csv).toContain('"Rank","Admission No","Student","Exam","Mathematics (/100)","Science (/100)"');
    expect(csv).toContain('"1","A-101","Riya Verma","Mid Term","94","90","184","200","92%","A+","PASS"');
  });
});
