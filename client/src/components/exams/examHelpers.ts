export interface GradeRule {
  grade: string;
  minPercentage: number;
  maxPercentage: number;
  remark?: string;
}

export interface ExamSubjectRef {
  subjectId: string | { _id: string; name?: string; code?: string };
  maxMarks: number;
  passMarks: number;
}

export interface MarkCell {
  value: string;
  absent: boolean;
}

export type StudentMarksMap = Record<string, MarkCell>;

export const DEFAULT_GRADE_RULES: GradeRule[] = [
  { grade: "A+", minPercentage: 90, maxPercentage: 100, remark: "Outstanding" },
  { grade: "A", minPercentage: 80, maxPercentage: 89.99, remark: "Excellent" },
  { grade: "B", minPercentage: 70, maxPercentage: 79.99, remark: "Very Good" },
  { grade: "C", minPercentage: 60, maxPercentage: 69.99, remark: "Good" },
  { grade: "D", minPercentage: 50, maxPercentage: 59.99, remark: "Satisfactory" },
  { grade: "E", minPercentage: 40, maxPercentage: 49.99, remark: "Pass" },
  { grade: "F", minPercentage: 0, maxPercentage: 39.99, remark: "Needs Improvement" },
];

export function getSubjectId(subject: ExamSubjectRef | { subjectId: any }): string {
  return typeof subject.subjectId === "string"
    ? subject.subjectId
    : String(subject.subjectId?._id ?? "");
}

export function getSubjectName(subject: ExamSubjectRef | { subjectId: any }): string {
  if (typeof subject.subjectId === "object" && subject.subjectId?.name) {
    return subject.subjectId.name;
  }
  return "Subject";
}

export function getSubjectCode(subject: ExamSubjectRef | { subjectId: any }): string {
  if (typeof subject.subjectId === "object" && subject.subjectId?.code) {
    return subject.subjectId.code;
  }
  return "";
}

export interface StudentMarkEvaluation {
  complete: boolean;
  valid: boolean;
  enteredCount: number;
  totalSubjects: number;
  obtainedMarks: number;
  totalMarks: number;
  percentage: number;
  grade: string;
  result: "pass" | "fail" | "incomplete";
  errors: string[];
}

export function evaluateStudentMarks(
  subjects: ExamSubjectRef[],
  marksBySubject: StudentMarksMap,
  gradeRules: GradeRule[] = DEFAULT_GRADE_RULES,
): StudentMarkEvaluation {
  const errors: string[] = [];
  let totalMarks = 0;
  let obtainedMarks = 0;
  let enteredCount = 0;
  let passed = true;

  for (const subject of subjects) {
    const id = getSubjectId(subject);
    const name = getSubjectName(subject);
    const cell = marksBySubject[id];
    totalMarks += Number(subject.maxMarks || 0);

    if (!cell) continue;

    if (cell.absent) {
      enteredCount += 1;
      passed = false;
      continue;
    }

    if (cell.value.trim() === "") continue;

    const numeric = Number(cell.value);
    if (Number.isNaN(numeric) || numeric < 0) {
      errors.push(`${name}: marks must be 0 or greater`);
      continue;
    }
    if (numeric > subject.maxMarks) {
      errors.push(`${name}: cannot exceed ${subject.maxMarks}`);
      continue;
    }

    enteredCount += 1;
    obtainedMarks += numeric;
    if (numeric < subject.passMarks) passed = false;
  }

  const totalSubjects = subjects.length;
  const complete = totalSubjects > 0 && enteredCount === totalSubjects && errors.length === 0;
  const percentage = totalMarks > 0 ? Math.round((obtainedMarks / totalMarks) * 10000) / 100 : 0;

  let grade = "—";
  if (complete) {
    const matched = [...(gradeRules.length ? gradeRules : DEFAULT_GRADE_RULES)]
      .sort((a, b) => b.minPercentage - a.minPercentage)
      .find((rule) => percentage >= rule.minPercentage && percentage <= rule.maxPercentage);
    grade = matched?.grade ?? "—";
  }

  return {
    complete,
    valid: errors.length === 0,
    enteredCount,
    totalSubjects,
    obtainedMarks,
    totalMarks,
    percentage,
    grade,
    result: !complete ? "incomplete" : passed ? "pass" : "fail",
    errors,
  };
}

export interface ExamResultLike {
  _id: string;
  studentId:
    | string
    | { _id: string; firstName?: string; lastName?: string; admissionNo?: string };
  obtainedMarks: number;
  totalMarks: number;
  percentage: number;
  grade: string;
  result: "pass" | "fail";
  status?: string;
  marks: Array<{
    subjectId: string | { _id: string; name?: string; code?: string };
    value: number;
    absent?: boolean;
  }>;
}

export interface RankedExamResult extends ExamResultLike {
  rank: number;
  studentName: string;
  admissionNo: string;
}

export function computeExamAnalytics(
  results: ExamResultLike[],
  examSubjects: ExamSubjectRef[] = [],
) {
  const sorted = [...results].sort((a, b) => {
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    return b.obtainedMarks - a.obtainedMarks;
  });

  let lastScore: number | null = null;
  let currentRank = 0;
  const rankedResults: RankedExamResult[] = sorted.map((item, idx) => {
    if (lastScore === null || item.percentage !== lastScore) {
      currentRank = idx + 1;
      lastScore = item.percentage;
    }
    const studentObj = typeof item.studentId === "object" ? item.studentId : null;
    const studentName = studentObj
      ? `${studentObj.firstName ?? ""} ${studentObj.lastName ?? ""}`.trim() || "Student"
      : "Student";
    return {
      ...item,
      rank: currentRank,
      studentName,
      admissionNo: studentObj?.admissionNo ?? "—",
    };
  });

  const evaluatedCount = rankedResults.length;
  const passCount = rankedResults.filter((item) => item.result === "pass").length;
  const failCount = evaluatedCount - passCount;
  const passRate = evaluatedCount ? Math.round((passCount / evaluatedCount) * 100) : 0;
  const averagePercentage = evaluatedCount
    ? Math.round(
        (rankedResults.reduce((sum, item) => sum + Number(item.percentage || 0), 0) /
          evaluatedCount) *
          10,
      ) / 10
    : 0;
  const highestPercentage = evaluatedCount ? rankedResults[0].percentage : 0;
  const lowestPercentage = evaluatedCount ? rankedResults[rankedResults.length - 1].percentage : 0;
  const topper = rankedResults[0] ?? null;

  const gradeCounts = new Map<string, number>();
  for (const item of rankedResults) {
    const key = item.grade || "N/A";
    gradeCounts.set(key, (gradeCounts.get(key) ?? 0) + 1);
  }
  const preferredOrder = ["A+", "A", "B", "C", "D", "E", "F"];
  const gradeDistribution = Array.from(gradeCounts.entries())
    .sort((a, b) => {
      const idxA = preferredOrder.indexOf(a[0]);
      const idxB = preferredOrder.indexOf(b[0]);
      if (idxA === -1 && idxB === -1) return a[0].localeCompare(b[0]);
      if (idxA === -1) return 1;
      if (idxB === -1) return -1;
      return idxA - idxB;
    })
    .map(([grade, count]) => ({ grade, count }));

  const subjectAverages = examSubjects.map((subject) => {
    const id = getSubjectId(subject);
    const name = getSubjectName(subject);
    let totalScore = 0;
    let presentCount = 0;
    let passedCount = 0;
    for (const item of rankedResults) {
      const entry = (item.marks ?? []).find((m) => getSubjectId(m) === id);
      if (!entry) continue;
      if (!entry.absent) {
        totalScore += Number(entry.value || 0);
        presentCount += 1;
        if (entry.value >= subject.passMarks) passedCount += 1;
      }
    }
    const avgScore = presentCount ? Math.round((totalScore / presentCount) * 10) / 10 : 0;
    const avgPercent =
      subject.maxMarks > 0 && presentCount
        ? Math.round((avgScore / subject.maxMarks) * 100)
        : 0;
    const subjectPassRate = evaluatedCount ? Math.round((passedCount / evaluatedCount) * 100) : 0;
    return {
      subjectId: id,
      name,
      maxMarks: subject.maxMarks,
      average: avgScore,
      avgPercent,
      passRate: subjectPassRate,
    };
  });

  return {
    evaluatedCount,
    passCount,
    failCount,
    passRate,
    averagePercentage,
    highestPercentage,
    lowestPercentage,
    topper,
    gradeDistribution,
    subjectAverages,
    rankedResults,
  };
}

function escapeCsvCell(value: string | number): string {
  return `"${String(value).replace(/"/g, '""')}"`;
}

export function examResultsToCsv(
  examName: string,
  rankedResults: RankedExamResult[],
  examSubjects: ExamSubjectRef[],
): string {
  const headers = [
    "Rank",
    "Admission No",
    "Student",
    "Exam",
    ...examSubjects.map((s) => `${getSubjectName(s)} (/${s.maxMarks})`),
    "Obtained",
    "Total",
    "Percentage",
    "Grade",
    "Result",
  ];
  const rows = rankedResults.map((row) => [
    row.rank,
    row.admissionNo,
    row.studentName,
    examName,
    ...examSubjects.map((subject) => {
      const id = getSubjectId(subject);
      const entry = (row.marks ?? []).find((m) => getSubjectId(m) === id);
      if (!entry) return "-";
      return entry.absent ? "AB" : entry.value;
    }),
    row.obtainedMarks,
    row.totalMarks,
    `${row.percentage}%`,
    row.grade,
    row.result.toUpperCase(),
  ]);
  return [headers, ...rows].map((line) => line.map(escapeCsvCell).join(",")).join("\n");
}
