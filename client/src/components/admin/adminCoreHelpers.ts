export function computeStudentTeacherRatio(students?: number, teachers?: number): string {
  const s = Number(students || 0);
  const t = Number(teachers || 0);
  if (s <= 0 || t <= 0) return "—";
  const ratio = Math.round((s / t) * 10) / 10;
  return `${Number.isInteger(ratio) ? ratio : ratio.toFixed(1)}:1`;
}

export interface DashboardAttendancePoint {
  date: string;
  present: number;
  total: number;
  rate: number;
}

export interface DashboardCollectionPoint {
  date: string;
  total: number;
}

export interface DashboardFeeStatusPoint {
  _id: string;
  count: number;
  total: number;
}

export function summarizeDashboardCharts(
  attendanceTrend: DashboardAttendancePoint[],
  collectionTrend: DashboardCollectionPoint[],
  feeStatus: DashboardFeeStatusPoint[],
) {
  const recordedDays = attendanceTrend.filter((d) => d.total > 0);
  const avgAttendanceRate = recordedDays.length
    ? Math.round((recordedDays.reduce((sum, d) => sum + d.rate, 0) / recordedDays.length) * 10) / 10
    : 0;

  const totalMonthCollection = collectionTrend.reduce((sum, d) => sum + Number(d.total || 0), 0);
  const activeCollectionDays = collectionTrend.filter((d) => Number(d.total || 0) > 0).length;
  const avgDailyCollection = collectionTrend.length ? Math.round(totalMonthCollection / collectionTrend.length) : 0;

  let peakCollectionDay: { date: string; total: number } | null = null;
  for (const point of collectionTrend) {
    const val = Number(point.total || 0);
    if (val > 0 && (!peakCollectionDay || val > peakCollectionDay.total)) {
      peakCollectionDay = { date: point.date, total: val };
    }
  }

  const totalFeeRows = feeStatus.reduce((sum, item) => sum + Number(item.count || 0), 0);
  const totalOutstandingExposure = feeStatus.reduce(
    (sum, item) => sum + (item._id === "paid" || item._id === "waived" ? 0 : Number(item.total || 0)),
    0,
  );

  return {
    avgAttendanceRate,
    recordedDaysCount: recordedDays.length,
    totalMonthCollection,
    activeCollectionDays,
    avgDailyCollection,
    peakCollectionDay,
    totalFeeRows,
    totalOutstandingExposure,
  };
}

export interface AnalyticsTrendPoint {
  date: string;
  attendanceRate: number;
  collection: number;
}

export interface AnalyticsDatasetLike {
  rangeDays?: number;
  snapshot?: {
    activeStudents?: number;
    activeTeachers?: number;
    classes?: number;
    attendanceRate?: number;
    collection?: number;
    feeDue?: number;
    feePaid?: number;
    feeOutstanding?: number;
  };
  trends?: AnalyticsTrendPoint[];
  dataQuality?: {
    activeStudentsMissingClass?: number;
    activeStudentsMissingSection?: number;
    attendanceRecordsWithDuplicateStudents?: number;
  };
}

export function summarizeAnalyticsMetrics(dataset?: AnalyticsDatasetLike | null) {
  const snapshot = dataset?.snapshot;
  const trends = dataset?.trends ?? [];
  const quality = dataset?.dataQuality;

  const feeDue = Number(snapshot?.feeDue || 0);
  const feePaid = Number(snapshot?.feePaid || 0);
  const feeCollectionRate = feeDue > 0 ? Math.min(100, Math.round((feePaid / feeDue) * 1000) / 10) : 0;

  const totalTrendCollection = trends.reduce((sum, d) => sum + Number(d.collection || 0), 0);
  const avgDailyCollection = trends.length ? Math.round(totalTrendCollection / trends.length) : 0;

  let peakCollection: { date: string; collection: number } | null = null;
  for (const row of trends) {
    if (row.collection > 0 && (!peakCollection || row.collection > peakCollection.collection)) {
      peakCollection = { date: row.date, collection: row.collection };
    }
  }

  const qualityIssues =
    Number(quality?.activeStudentsMissingClass || 0) +
    Number(quality?.activeStudentsMissingSection || 0) +
    Number(quality?.attendanceRecordsWithDuplicateStudents || 0);

  return {
    feeCollectionRate,
    studentTeacherRatio: computeStudentTeacherRatio(snapshot?.activeStudents, snapshot?.activeTeachers),
    avgDailyCollection,
    peakCollection,
    qualityIssues,
  };
}

function csvCell(value: string | number): string {
  return `"${String(value).replace(/"/g, '""')}"`;
}

export function buildAnalyticsCsv(trends: AnalyticsTrendPoint[]): string {
  const headers = ["Date", "Attendance Rate (%)", "Collection (INR)"];
  const rows = trends.map((t) => [t.date, t.attendanceRate, t.collection]);
  return [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");
}

export interface TeacherLike {
  _id: string;
  employeeId: string;
  firstName: string;
  lastName?: string;
  email: string;
  phone?: string;
  qualification?: string;
  experience?: number;
  salary?: number;
  status: string;
  subjects?: Array<string | { _id: string; name?: string; code?: string }>;
  classTeacherOf?: Array<string | { _id: string; displayName?: string; name?: string }>;
}

export function summarizeTeachers(teachers: TeacherLike[]) {
  const count = teachers.length;
  const totalPayroll = teachers.reduce((sum, t) => sum + Number(t.salary || 0), 0);
  const avgExperience = count
    ? Math.round((teachers.reduce((sum, t) => sum + Number(t.experience || 0), 0) / count) * 10) / 10
    : 0;
  const classTeachersCount = teachers.filter((t) => (t.classTeacherOf?.length ?? 0) > 0).length;
  const unassignedSubjectsCount = teachers.filter((t) => (t.subjects?.length ?? 0) === 0).length;

  return {
    count,
    totalPayroll,
    avgExperience,
    classTeachersCount,
    unassignedSubjectsCount,
  };
}

export function teachersToCsv(teachers: TeacherLike[]): string {
  const headers = [
    "Employee ID",
    "Name",
    "Email",
    "Phone",
    "Qualification",
    "Experience (yrs)",
    "Salary",
    "Status",
    "Subjects",
    "Class Teacher Of",
  ];
  const rows = teachers.map((t) => {
    const subs = (t.subjects ?? [])
      .map((s) => (typeof s === "object" ? s.name || s.code || "" : s))
      .filter(Boolean)
      .join(" | ");
    const classes = (t.classTeacherOf ?? [])
      .map((c) => (typeof c === "object" ? c.displayName || c.name || "" : c))
      .filter(Boolean)
      .join(" | ");
    return [
      t.employeeId,
      `${t.firstName} ${t.lastName || ""}`.trim(),
      t.email,
      t.phone || "",
      t.qualification || "",
      Number(t.experience || 0),
      Number(t.salary || 0),
      t.status,
      subs,
      classes,
    ];
  });
  return [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");
}

export interface AcademicClassLike {
  _id: string;
  name: string;
  displayName: string;
  capacity?: number;
  classTeacherId?: string | { _id: string; firstName?: string; lastName?: string } | null;
  sectionIds?: unknown[];
}

export interface AcademicSectionLike {
  _id: string;
  name: string;
  capacity?: number;
  classId?: string | { _id: string; displayName?: string };
}

export interface AcademicSubjectLike {
  _id: string;
  name: string;
  code: string;
  teacherId?: string | { _id: string; firstName?: string; lastName?: string } | null;
  classIds?: Array<string | { _id: string; displayName?: string }>;
}

export function summarizeAcademics(
  classes: AcademicClassLike[],
  sections: AcademicSectionLike[],
  subjects: AcademicSubjectLike[],
) {
  const totalSectionSeats = sections.reduce((sum, s) => sum + Number(s.capacity || 0), 0);
  const totalClassSeats = classes.reduce((sum, c) => sum + Number(c.capacity || 0), 0);
  const totalSeats = totalSectionSeats > 0 ? totalSectionSeats : totalClassSeats;

  const classesWithoutTeacher = classes.filter((c) => !c.classTeacherId).length;
  const subjectsWithoutTeacher = subjects.filter((s) => !s.teacherId).length;

  const sectionCountByClass = new Map<string, { sections: number; seats: number }>();
  for (const s of sections) {
    const cid = typeof s.classId === "object" ? s.classId?._id : s.classId;
    if (!cid) continue;
    const prev = sectionCountByClass.get(cid) ?? { sections: 0, seats: 0 };
    prev.sections += 1;
    prev.seats += Number(s.capacity || 0);
    sectionCountByClass.set(cid, prev);
  }

  const classCapacityChart = classes.map((c) => {
    const secStats = sectionCountByClass.get(c._id);
    return {
      name: c.displayName || c.name,
      seats: secStats && secStats.seats > 0 ? secStats.seats : Number(c.capacity || 0),
      sections: secStats ? secStats.sections : c.sectionIds?.length ?? 0,
    };
  });

  return {
    totalSeats,
    classesWithoutTeacher,
    subjectsWithoutTeacher,
    classCapacityChart,
  };
}
