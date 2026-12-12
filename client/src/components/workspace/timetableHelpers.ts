export interface TimetablePeriodItem {
  _id: string;
  dayOfWeek?: number;
  startTime: string;
  endTime: string;
  periodLabel?: string;
  academicYearId?: string | { _id?: string; name?: string };
  subjectId?: string | { _id?: string; name?: string; code?: string };
  classId?: string | { _id?: string; displayName?: string; name?: string };
  sectionId?: string | { _id?: string; name?: string };
  teacherId?: string | { _id?: string; firstName?: string; lastName?: string };
  roomNumber?: string;
  conflicts?: string[];
}

export interface GroupedDay {
  name: string;
  day: number;
  entries: TimetablePeriodItem[];
}

export interface SubjectStyle {
  card: string;
  badge: string;
  dot: string;
}

const SUBJECT_PALETTES: SubjectStyle[] = [
  {
    card: "border-indigo-200/90 bg-indigo-50/75 hover:bg-indigo-100/70 text-indigo-950",
    badge: "bg-indigo-100 text-indigo-800",
    dot: "bg-indigo-500",
  },
  {
    card: "border-emerald-200/90 bg-emerald-50/75 hover:bg-emerald-100/70 text-emerald-950",
    badge: "bg-emerald-100 text-emerald-800",
    dot: "bg-emerald-500",
  },
  {
    card: "border-sky-200/90 bg-sky-50/75 hover:bg-sky-100/70 text-sky-950",
    badge: "bg-sky-100 text-sky-800",
    dot: "bg-sky-500",
  },
  {
    card: "border-amber-200/90 bg-amber-50/75 hover:bg-amber-100/70 text-amber-950",
    badge: "bg-amber-100 text-amber-800",
    dot: "bg-amber-500",
  },
  {
    card: "border-rose-200/90 bg-rose-50/75 hover:bg-rose-100/70 text-rose-950",
    badge: "bg-rose-100 text-rose-800",
    dot: "bg-rose-500",
  },
  {
    card: "border-teal-200/90 bg-teal-50/75 hover:bg-teal-100/70 text-teal-950",
    badge: "bg-teal-100 text-teal-800",
    dot: "bg-teal-500",
  },
  {
    card: "border-violet-200/90 bg-violet-50/75 hover:bg-violet-100/70 text-violet-950",
    badge: "bg-violet-100 text-violet-800",
    dot: "bg-violet-500",
  },
];

export function getSubjectTint(subjectName?: string): SubjectStyle {
  if (!subjectName) return SUBJECT_PALETTES[2];
  let hash = 0;
  for (let i = 0; i < subjectName.length; i += 1) {
    hash = (hash * 31 + subjectName.charCodeAt(i)) >>> 0;
  }
  return SUBJECT_PALETTES[hash % SUBJECT_PALETTES.length];
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function addMinutesToTime(hhmm: string, minutesToAdd: number): string {
  const total = Math.min(23 * 60 + 59, Math.max(0, timeToMinutes(hhmm) + minutesToAdd));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function computeDurationMinutes(startTime: string, endTime: string): number {
  const diff = timeToMinutes(endTime) - timeToMinutes(startTime);
  return diff > 0 ? diff : 0;
}

function refId(ref: unknown): string {
  if (!ref) return "";
  if (typeof ref === "string") return ref;
  return String((ref as { _id?: string })._id || "");
}

export function getPeriodDisplay(item: TimetablePeriodItem): {
  subjectName: string;
  teacherName: string;
  classLabel: string;
} {
  const subjectObj = typeof item.subjectId === "object" ? item.subjectId : undefined;
  const teacherObj = typeof item.teacherId === "object" ? item.teacherId : undefined;
  const classObj = typeof item.classId === "object" ? item.classId : undefined;
  const sectionObj = typeof item.sectionId === "object" ? item.sectionId : undefined;

  return {
    subjectName: subjectObj?.name || "",
    teacherName: teacherObj ? `${teacherObj.firstName || ""} ${teacherObj.lastName || ""}`.trim() : "",
    classLabel: [classObj?.displayName || classObj?.name, sectionObj?.name].filter(Boolean).join(" "),
  };
}

export function groupAndAnalyzeTimetable(days: string[], entries: TimetablePeriodItem[]): {
  grouped: GroupedDay[];
  conflictCount: number;
  totalMinutes: number;
  teacherLoads: Array<{ teacherId: string; teacherName: string; periods: number; minutes: number }>;
  uniqueRooms: number;
} {
  let conflictEntries = 0;
  let totalMinutes = 0;
  const teacherMap = new Map<string, { teacherId: string; teacherName: string; periods: number; minutes: number }>();
  const rooms = new Set<string>();

  const grouped: GroupedDay[] = days.map((name, index) => {
    const dayNum = index + 1;
    const periods = entries
      .filter((item) => item.dayOfWeek === dayNum)
      .slice()
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    const issues = new Map<string, Set<string>>();
    for (let i = 0; i < periods.length; i += 1) {
      const first = periods[i];
      for (let j = i + 1; j < periods.length; j += 1) {
        const second = periods[j];
        if (second.startTime >= first.endTime) break;
        if (refId(first.academicYearId) !== refId(second.academicYearId)) continue;

        const labels: string[] = [];
        if (first.teacherId && refId(first.teacherId) === refId(second.teacherId)) labels.push("Teacher");
        if (first.roomNumber && second.roomNumber && first.roomNumber.toLowerCase() === second.roomNumber.toLowerCase()) {
          labels.push("Room");
        }
        if (
          first.classId &&
          refId(first.classId) === refId(second.classId) &&
          (!first.sectionId || !second.sectionId || refId(first.sectionId) === refId(second.sectionId))
        ) {
          labels.push("Class");
        }

        if (labels.length > 0) {
          for (const item of [first, second]) {
            issues.set(item._id, new Set([...(issues.get(item._id) ?? []), ...labels]));
          }
        }
      }
    }

    const enriched = periods.map((item) => {
      const conflicts = [...(issues.get(item._id) ?? [])];
      if (conflicts.length > 0) conflictEntries += 1;

      const mins = computeDurationMinutes(item.startTime, item.endTime);
      totalMinutes += mins;

      if (item.roomNumber?.trim()) rooms.add(item.roomNumber.trim().toLowerCase());

      const tid = refId(item.teacherId);
      if (tid) {
        const teacherObj = typeof item.teacherId === "object" ? item.teacherId : undefined;
        const nameLabel =
          teacherObj?.firstName || teacherObj?.lastName
            ? `${teacherObj.firstName || ""} ${teacherObj.lastName || ""}`.trim()
            : "Assigned Teacher";
        const existing = teacherMap.get(tid) ?? { teacherId: tid, teacherName: nameLabel, periods: 0, minutes: 0 };
        existing.periods += 1;
        existing.minutes += mins;
        teacherMap.set(tid, existing);
      }

      return { ...item, conflicts };
    });

    return { name, day: dayNum, entries: enriched };
  });

  const teacherLoads = [...teacherMap.values()].sort((a, b) => b.periods - a.periods);
  return {
    grouped,
    conflictCount: conflictEntries,
    totalMinutes,
    teacherLoads,
    uniqueRooms: rooms.size,
  };
}

export function findLiveFormConflicts(
  entries: TimetablePeriodItem[],
  candidate: {
    editingId?: string | null;
    academicYearId: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    classId: string;
    sectionId?: string;
    teacherId: string;
    roomNumber?: string;
  },
): string[] {
  if (!candidate.academicYearId || !candidate.startTime || !candidate.endTime || candidate.startTime >= candidate.endTime) {
    return [];
  }
  const warnings = new Set<string>();

  for (const existing of entries) {
    if (candidate.editingId && existing._id === candidate.editingId) continue;
    if (existing.dayOfWeek !== candidate.dayOfWeek) continue;
    if (refId(existing.academicYearId) !== candidate.academicYearId) continue;
    if (!(candidate.startTime < existing.endTime && existing.startTime < candidate.endTime)) continue;

    const slotDesc = `${existing.startTime}–${existing.endTime}`;
    const subjectName = typeof existing.subjectId === "object" ? existing.subjectId?.name || "another lesson" : "another lesson";

    if (candidate.teacherId && refId(existing.teacherId) === candidate.teacherId) {
      warnings.add(`Teacher already booked during ${slotDesc} (${subjectName})`);
    }
    if (
      candidate.classId &&
      refId(existing.classId) === candidate.classId &&
      (!candidate.sectionId || !existing.sectionId || refId(existing.sectionId) === candidate.sectionId)
    ) {
      warnings.add(`Class/Section already has ${subjectName} at ${slotDesc}`);
    }
    if (
      candidate.roomNumber?.trim() &&
      existing.roomNumber?.trim() &&
      candidate.roomNumber.trim().toLowerCase() === existing.roomNumber.trim().toLowerCase()
    ) {
      warnings.add(`Room ${existing.roomNumber} is occupied at ${slotDesc}`);
    }
  }

  return [...warnings];
}

export function timetableToCsv(days: string[], entries: TimetablePeriodItem[]): string {
  const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const rows = [["Day", "Period", "Start", "End", "Class", "Section", "Subject", "Teacher", "Room"]];
  const sorted = entries
    .slice()
    .sort((a, b) => (a.dayOfWeek ?? 0) - (b.dayOfWeek ?? 0) || a.startTime.localeCompare(b.startTime));

  for (const item of sorted) {
    const dayName = days[(item.dayOfWeek ?? 1) - 1] || `Day ${item.dayOfWeek ?? ""}`;
    const cls = typeof item.classId === "object" ? item.classId?.displayName || item.classId?.name || "" : "";
    const sec = typeof item.sectionId === "object" ? item.sectionId?.name || "" : "";
    const sub = typeof item.subjectId === "object" ? item.subjectId?.name || "" : "";
    const teacher =
      typeof item.teacherId === "object"
        ? `${item.teacherId?.firstName || ""} ${item.teacherId?.lastName || ""}`.trim()
        : "";
    rows.push([
      dayName,
      item.periodLabel || "",
      item.startTime,
      item.endTime,
      cls,
      sec,
      sub,
      teacher,
      item.roomNumber || "",
    ]);
  }
  return rows.map((row) => row.map(escape).join(",")).join("\n");
}
