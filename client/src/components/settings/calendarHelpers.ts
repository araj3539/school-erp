export type CalendarEventType = "holiday" | "working_day" | "exam" | "event" | "closure";
export type CalendarScope = "school" | "class" | "section";

export interface AcademicCalendarEventItem {
  _id: string;
  academicYearId: string;
  title: string;
  type: CalendarEventType;
  startDate: string;
  endDate: string;
  allDay: boolean;
  description?: string;
  appliesTo: CalendarScope;
  classId?: string;
  sectionId?: string;
}

export interface CalendarGridCell {
  isoDate: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

export const CALENDAR_EVENT_META: Record<
  CalendarEventType,
  {
    label: string;
    pillClass: string;
    dotClass: string;
    badgeVariant: "danger" | "info" | "warning" | "success" | "default";
  }
> = {
  holiday: {
    label: "Holiday",
    pillClass: "border-rose-200 bg-rose-50 text-rose-800",
    dotClass: "bg-rose-500",
    badgeVariant: "danger",
  },
  exam: {
    label: "Exam",
    pillClass: "border-amber-200 bg-amber-50 text-amber-800",
    dotClass: "bg-amber-500",
    badgeVariant: "warning",
  },
  event: {
    label: "School event",
    pillClass: "border-sky-200 bg-sky-50 text-sky-800",
    dotClass: "bg-sky-500",
    badgeVariant: "info",
  },
  working_day: {
    label: "Working day",
    pillClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
    dotClass: "bg-emerald-500",
    badgeVariant: "success",
  },
  closure: {
    label: "Closure",
    pillClass: "border-slate-300 bg-slate-100 text-slate-800",
    dotClass: "bg-slate-600",
    badgeVariant: "default",
  },
};

function toIsoDateKey(year: number, monthIndex: number, day: number): string {
  const date = new Date(Date.UTC(year, monthIndex, day));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function buildCalendarMonthGrid(year: number, monthIndex: number): CalendarGridCell[] {
  const firstDayWeekday = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const totalCells = firstDayWeekday + daysInMonth > 35 ? 42 : 35;

  const cells: CalendarGridCell[] = [];
  for (let idx = 0; idx < totalCells; idx += 1) {
    const dayOffset = idx - firstDayWeekday + 1;
    const cellDate = new Date(Date.UTC(year, monthIndex, dayOffset));
    const cellYear = cellDate.getUTCFullYear();
    const cellMonth = cellDate.getUTCMonth();
    const cellDay = cellDate.getUTCDate();
    cells.push({
      isoDate: toIsoDateKey(cellYear, cellMonth, cellDay),
      dayNumber: cellDay,
      inCurrentMonth: cellYear === year && cellMonth === monthIndex,
    });
  }
  return cells;
}

export function normalizeDateKey(value?: string | null): string {
  if (!value) return "";
  return String(value).slice(0, 10);
}

export function eventOverlapsDate(
  event: Pick<AcademicCalendarEventItem, "startDate" | "endDate">,
  isoDate: string,
): boolean {
  const start = normalizeDateKey(event.startDate);
  const end = normalizeDateKey(event.endDate);
  if (!start || !end) return false;
  return start <= isoDate && isoDate <= end;
}
