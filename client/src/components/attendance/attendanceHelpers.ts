export type AttendanceStatus = "present" | "absent" | "late" | "half_day" | "on_leave";
export type AttendanceLifecycle = "MARKED" | "LOCKED" | "CORRECTION_REQUESTED" | "CORRECTED";

export interface AttendanceRecordItem {
  studentId: string | { _id: string };
  status: AttendanceStatus;
  remark?: string;
}

export interface AttendanceDraftRecord {
  status: AttendanceStatus;
  remark: string;
}

export type AttendanceDraft = Record<string, AttendanceDraftRecord>;

export interface AttendanceStatusOption {
  value: AttendanceStatus;
  label: string;
  short: string;
  activeClass: string;
  badgeClass: string;
  cellClass: string;
}

export const ATTENDANCE_STATUS_OPTIONS: readonly AttendanceStatusOption[] = [
  {
    value: "present",
    label: "Present",
    short: "P",
    activeClass: "border-emerald-600 bg-emerald-600 text-white shadow-sm shadow-emerald-600/20",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700",
    cellClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  {
    value: "absent",
    label: "Absent",
    short: "A",
    activeClass: "border-rose-600 bg-rose-600 text-white shadow-sm shadow-rose-600/20",
    badgeClass: "border-rose-200 bg-rose-50 text-rose-700",
    cellClass: "bg-rose-100 text-rose-800 border-rose-200",
  },
  {
    value: "late",
    label: "Late",
    short: "L",
    activeClass: "border-amber-500 bg-amber-500 text-white shadow-sm shadow-amber-500/20",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
    cellClass: "bg-amber-100 text-amber-800 border-amber-200",
  },
  {
    value: "half_day",
    label: "Half Day",
    short: "HD",
    activeClass: "border-sky-600 bg-sky-600 text-white shadow-sm shadow-sky-600/20",
    badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
    cellClass: "bg-sky-100 text-sky-800 border-sky-200",
  },
  {
    value: "on_leave",
    label: "On Leave",
    short: "OL",
    activeClass: "border-slate-600 bg-slate-600 text-white shadow-sm shadow-slate-600/20",
    badgeClass: "border-slate-200 bg-slate-100 text-slate-700",
    cellClass: "bg-slate-200 text-slate-700 border-slate-300",
  },
] as const;

export const STATUS_META_MAP: Record<AttendanceStatus, AttendanceStatusOption> = {
  present: ATTENDANCE_STATUS_OPTIONS[0],
  absent: ATTENDANCE_STATUS_OPTIONS[1],
  late: ATTENDANCE_STATUS_OPTIONS[2],
  half_day: ATTENDANCE_STATUS_OPTIONS[3],
  on_leave: ATTENDANCE_STATUS_OPTIONS[4],
};

export function shiftCalendarDate(dateStr: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return dateStr;
  const [, y, m, d] = match;
  const dt = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d) + deltaDays));
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dt.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function normalizeRecordStudentId(studentId: string | { _id: string }): string {
  return typeof studentId === "string" ? studentId : studentId._id;
}

export function buildAttendanceDraft(
  students: Array<{ _id: string }>,
  existingRecords?: AttendanceRecordItem[] | null,
): AttendanceDraft {
  const existingMap = new Map<string, AttendanceRecordItem>();
  for (const record of existingRecords ?? []) {
    existingMap.set(normalizeRecordStudentId(record.studentId), record);
  }
  const result: AttendanceDraft = {};
  for (const student of students) {
    const existing = existingMap.get(student._id);
    result[student._id] = {
      status: existing?.status ?? "present",
      remark: existing?.remark ?? "",
    };
  }
  return result;
}

export function hasAttendanceDraftChanges(draft: AttendanceDraft, baseline: AttendanceDraft): boolean {
  const draftKeys = Object.keys(draft);
  const baseKeys = Object.keys(baseline);
  if (draftKeys.length !== baseKeys.length) return true;
  for (const key of draftKeys) {
    const a = draft[key];
    const b = baseline[key];
    if (!b || a.status !== b.status || a.remark.trim() !== b.remark.trim()) return true;
  }
  return false;
}

export interface AttendanceDraftSummary {
  total: number;
  present: number;
  absent: number;
  late: number;
  halfDay: number;
  onLeave: number;
  attendanceRate: number;
}

export function summarizeAttendanceDraft(draft: AttendanceDraft): AttendanceDraftSummary {
  const entries = Object.values(draft);
  const counts = { present: 0, absent: 0, late: 0, halfDay: 0, onLeave: 0 };
  for (const entry of entries) {
    if (entry.status === "present") counts.present += 1;
    else if (entry.status === "absent") counts.absent += 1;
    else if (entry.status === "late") counts.late += 1;
    else if (entry.status === "half_day") counts.halfDay += 1;
    else if (entry.status === "on_leave") counts.onLeave += 1;
  }
  const total = entries.length;
  const attended = counts.present + counts.late + counts.halfDay * 0.5;
  const attendanceRate = total > 0 ? Math.round((attended / total) * 100) : 0;
  return { total, ...counts, attendanceRate };
}

export interface MonthlyReportStudentRow {
  studentId: string;
  admissionNo: string;
  name: string;
  attendance: Array<AttendanceStatus | null>;
  counts: {
    present: number;
    absent: number;
    late: number;
    halfDay: number;
    onLeave: number;
  };
}

export interface EnrichedMonthlyRow extends MonthlyReportStudentRow {
  recordedDays: number;
  rate: number;
  isLowAttendance: boolean;
}

export function summarizeMonthlyReport(rows: MonthlyReportStudentRow[], threshold = 75) {
  const enriched: EnrichedMonthlyRow[] = rows.map((row) => {
    const recordedDays =
      row.counts.present +
      row.counts.absent +
      row.counts.late +
      row.counts.halfDay +
      row.counts.onLeave;
    const attended = row.counts.present + row.counts.late + row.counts.halfDay * 0.5;
    const rate = recordedDays > 0 ? Math.round((attended / recordedDays) * 100) : 0;
    return {
      ...row,
      recordedDays,
      rate,
      isLowAttendance: recordedDays > 0 && rate < threshold,
    };
  });

  const sessionCount = enriched.reduce((max, row) => Math.max(max, row.attendance.length), 0);
  const rowsWithData = enriched.filter((row) => row.recordedDays > 0);
  const averageRate = rowsWithData.length
    ? Math.round(rowsWithData.reduce((sum, row) => sum + row.rate, 0) / rowsWithData.length)
    : 0;
  const lowAttendanceCount = enriched.filter((row) => row.isLowAttendance).length;

  return {
    rows: enriched,
    sessionCount,
    averageRate,
    lowAttendanceCount,
  };
}

function escapeCsvCell(value: string | number): string {
  const text = String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export function monthlyReportToCsv(rows: EnrichedMonthlyRow[], month: number, year: number): string {
  const maxSessions = rows.reduce((max, row) => Math.max(max, row.attendance.length), 0);
  const sessionHeaders = Array.from({ length: maxSessions }, (_, idx) => `Day ${idx + 1}`);
  const header = [
    "Admission No",
    "Student Name",
    "Month",
    "Present",
    "Absent",
    "Late",
    "Half Day",
    "On Leave",
    "Attendance %",
    ...sessionHeaders,
  ];
  const monthLabel = `${year}-${String(month).padStart(2, "0")}`;
  const body = rows.map((row) => [
    row.admissionNo,
    row.name,
    monthLabel,
    row.counts.present,
    row.counts.absent,
    row.counts.late,
    row.counts.halfDay,
    row.counts.onLeave,
    `${row.rate}%`,
    ...Array.from({ length: maxSessions }, (_, idx) => {
      const status = row.attendance[idx];
      return status ? STATUS_META_MAP[status].short : "-";
    }),
  ]);
  return [header, ...body].map((line) => line.map(escapeCsvCell).join(",")).join("\n");
}
