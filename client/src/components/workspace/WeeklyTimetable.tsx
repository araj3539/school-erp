import { useState } from "react";
import { AlertTriangle, Copy, Edit3, MapPin, Plus, Trash2, UserRound } from "lucide-react";
import { cn } from "../../utils";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { getPeriodDisplay, getSubjectTint, type GroupedDay, type TimetablePeriodItem } from "./timetableHelpers";

export type Period = TimetablePeriodItem;
export type Day = GroupedDay;

const slots = [
  ["09:00", "09:45"],
  ["09:45", "10:30"],
  ["10:45", "11:30"],
  ["11:30", "12:15"],
  ["13:00", "13:45"],
  ["13:45", "14:30"],
];

const lessons = [
  "Mathematics",
  "English",
  "Science",
  "History",
  "Geography",
  "Art",
];

export const demoWeek: Day[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
].map((name, d) => ({
  name,
  day: d + 1,
  entries: slots.map(([startTime, endTime], p) => ({
    _id: `demo-${d}-${p}`,
    dayOfWeek: d + 1,
    startTime,
    endTime,
    periodLabel: `Period ${p + 1}`,
    subjectId: { name: lessons[(d + p) % lessons.length] },
    classId: { displayName: "Class 8" },
    sectionId: { name: "A" },
    teacherId: { firstName: ["Asha", "Rohan", "Meera", "Kiran", "Neha", "Dev"][(d + p) % 6], lastName: "" },
    roomNumber: String(201 + ((d + p) % 5)),
  })),
}));

export interface QuickAddSlot {
  day: number;
  startTime: string;
  endTime: string;
  periodLabel?: string;
}

export function WeeklyTimetable({
  grouped,
  loading,
  enabled,
  todayDayOfWeek,
  onEdit,
  onDelete,
  onMove,
  onDuplicate,
  onQuickAdd,
}: {
  grouped: Day[];
  loading: boolean;
  enabled: boolean;
  todayDayOfWeek?: number;
  onEdit: (p: Period) => void;
  onDelete: (p: Period) => void;
  onMove: (p: Period, day: number) => void;
  onDuplicate?: (p: Period) => void;
  onQuickAdd?: (slot: QuickAddSlot) => void;
}) {
  const [selection, setSelection] = useState<{ day: number; slot: string } | null>(null);
  const [dragOverCell, setDragOverCell] = useState<string | null>(null);

  const rows = new Map<
    string,
    {
      start: string;
      end: string;
      number?: string;
      periodLabel?: string;
      cells: Map<number, Period[]>;
    }
  >();

  for (const day of grouped) {
    for (const p of day.entries) {
      const number = /^\s*(?:period\s*)?(\d+)\s*$/i.exec(p.periodLabel ?? "")?.[1];
      const key = number ? `period-${Number(number)}` : `${p.startTime}-${p.endTime}`;
      const row = rows.get(key) ?? {
        start: p.startTime,
        end: p.endTime,
        number,
        periodLabel: p.periodLabel,
        cells: new Map<number, Period[]>(),
      };
      if (p.startTime < row.start) row.start = p.startTime;
      row.cells.set(day.day, [...(row.cells.get(day.day) ?? []), p]);
      rows.set(key, row);
    }
  }

  const sorted = [...rows].sort(([, a], [, b]) =>
    a.number && b.number ? Number(a.number) - Number(b.number) : a.start.localeCompare(b.start),
  );

  const selectedDay = grouped.find((d) => d.day === selection?.day);
  const selected = selection && rows.get(selection.slot)?.cells.get(selection.day);

  if (loading) {
    return (
      <div role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading timetable…
      </div>
    );
  }

  if (!rows.size) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center">
        <p className="text-sm font-medium text-slate-800">No periods match this timetable.</p>
        <p className="mt-1 text-xs text-slate-500">
          Adjust the filters above or add a new period to build this schedule.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full border-collapse text-left text-sm text-slate-800">
          <caption className="sr-only">Weekly timetable by period and day</caption>
          <thead className="bg-slate-50/90">
            <tr>
              <th scope="col" className="sticky left-0 z-10 border-b border-slate-200 bg-slate-100 p-3.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                Period
              </th>
              {grouped.map((d) => {
                const isToday = todayDayOfWeek === d.day;
                return (
                  <th
                    key={d.day}
                    scope="col"
                    className={cn(
                      "min-w-[155px] border-b border-l border-slate-200 p-3.5 font-semibold text-slate-800",
                      isToday && "border-b-2 border-b-primary-600 bg-primary-50/60 text-primary-900",
                    )}
                  >
                    {d.name}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sorted.map(([key, row], i) => (
              <tr key={key} className="border-t border-slate-100">
                <th
                  scope="row"
                  title={`${row.start}–${row.end}`}
                  className="sticky left-0 z-10 min-w-20 border-r border-slate-200 bg-slate-50 p-3 text-center font-semibold text-slate-700"
                >
                  {row.number ?? i + 1}
                </th>
                {grouped.map((d) => {
                  const periods = row.cells.get(d.day) ?? [];
                  const first = periods[0];
                  const cellKey = `${key}:${d.day}`;
                  const isToday = todayDayOfWeek === d.day;
                  const isDragTarget = dragOverCell === cellKey;
                  const hasConflict = periods.some((p) => p.conflicts?.length);
                  const firstMeta = first ? getPeriodDisplay(first) : null;
                  const tint = getSubjectTint(firstMeta?.subjectName);
                  const teacherName = firstMeta?.teacherName || "";
                  const classBadge = firstMeta?.classLabel || "";

                  return (
                    <td
                      key={d.day}
                      className={cn(
                        "border-l border-slate-100 p-1.5 align-top transition-colors",
                        isToday && "bg-primary-50/20",
                        isDragTarget && "bg-primary-50/80 ring-2 ring-inset ring-primary-500",
                      )}
                      onDragOver={(e) => {
                        if (enabled) {
                          e.preventDefault();
                          if (dragOverCell !== cellKey) setDragOverCell(cellKey);
                        }
                      }}
                      onDragLeave={() => {
                        if (dragOverCell === cellKey) setDragOverCell(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOverCell(null);
                        const id = e.dataTransfer.getData("application/x-school-period");
                        const source = grouped.find((day) => day.entries.some((p) => p._id === id));
                        const p = source?.entries.find((p) => p._id === id);
                        if (enabled && p && source?.day !== d.day && row.cells.get(source!.day)?.includes(p)) {
                          onMove(p, d.day);
                        }
                      }}
                    >
                      {first ? (
                        <button
                          type="button"
                          draggable={enabled && periods.length === 1}
                          onDragStart={(e) => e.dataTransfer.setData("application/x-school-period", first._id)}
                          onDragEnd={() => setDragOverCell(null)}
                          onClick={() => setSelection({ day: d.day, slot: key })}
                          className={cn(
                            "group block w-full rounded-xl border p-2.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500",
                            hasConflict
                              ? "border-amber-300 bg-amber-50/90 text-amber-950 hover:bg-amber-100/80"
                              : tint.card,
                          )}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <span className="line-clamp-1 font-semibold">
                              {periods.length === 1
                                ? firstMeta?.subjectName || "Subject unavailable"
                                : `${periods.length} scheduled lessons`}
                            </span>
                            {hasConflict ? (
                              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                            ) : (
                              <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", tint.dot)} />
                            )}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] tabular-nums opacity-80">
                            <span>
                              {first.startTime}–{first.endTime}
                              {periods.some((p) => p.startTime !== first.startTime || p.endTime !== first.endTime)
                                ? " · varies"
                                : ""}
                            </span>
                            {periods.length === 1 && first.roomNumber && <span>Rm {first.roomNumber}</span>}
                          </div>

                          {periods.length === 1 && (teacherName || classBadge) && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[11px] opacity-85">
                              {classBadge && (
                                <span className={cn("rounded px-1.5 py-0.5 font-medium", tint.badge)}>{classBadge}</span>
                              )}
                              {teacherName && <span className="truncate">{teacherName}</span>}
                            </div>
                          )}

                          {hasConflict && (
                            <span className="mt-1 block text-[11px] font-semibold text-amber-800">Overlap</span>
                          )}
                        </button>
                      ) : enabled && onQuickAdd ? (
                        <button
                          type="button"
                          onClick={() =>
                            onQuickAdd({
                              day: d.day,
                              startTime: row.start,
                              endTime: row.end,
                              periodLabel: row.periodLabel || `Period ${row.number ?? i + 1}`,
                            })
                          }
                          aria-label={`Assign ${d.name} ${row.periodLabel || `Period ${i + 1}`}`}
                          className="flex min-h-[72px] w-full items-center justify-center rounded-xl border border-dashed border-transparent text-slate-300 transition-colors hover:border-primary-300 hover:bg-primary-50/50 hover:text-primary-600"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      ) : (
                        <span className="block p-3 text-center text-slate-300" aria-label="No period">
                          —
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        isOpen={Boolean(selected?.length)}
        title={selectedDay ? `${selectedDay.name} · Period details` : "Period details"}
        onClose={() => setSelection(null)}
      >
        <div className="space-y-3">
          {selected?.map((p) => {
            const { subjectName, teacherName: teacher, classLabel: cls } = getPeriodDisplay(p);
            return (
              <article key={p._id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      {subjectName || "Subject unavailable"}
                    </h3>
                    <p className="mt-0.5 text-sm font-medium text-slate-600">
                      {[p.periodLabel, `${p.startTime}–${p.endTime}`, cls].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {Boolean(p.conflicts?.length) && <Badge variant="warning">Overlap: {p.conflicts?.join(", ")}</Badge>}
                </div>

                {(teacher || p.roomNumber) && (
                  <div className="mt-2.5 flex flex-wrap gap-4 text-xs text-slate-600">
                    {teacher && (
                      <span className="inline-flex items-center gap-1.5">
                        <UserRound className="h-3.5 w-3.5 text-slate-400" />
                        {teacher}
                      </span>
                    )}
                    {p.roomNumber && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        Room {p.roomNumber}
                      </span>
                    )}
                  </div>
                )}

                {enabled && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-200/80 pt-3">
                    <Button
                      size="sm"
                      onClick={() => {
                        setSelection(null);
                        onEdit(p);
                      }}
                    >
                      <Edit3 className="mr-1.5 h-3.5 w-3.5" />
                      Edit
                    </Button>
                    {onDuplicate && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelection(null);
                          onDuplicate(p);
                        }}
                      >
                        <Copy className="mr-1.5 h-3.5 w-3.5" />
                        Duplicate
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-red-600 hover:bg-red-50 hover:text-red-700"
                      onClick={() => {
                        setSelection(null);
                        onDelete(p);
                      }}
                    >
                      <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                      Delete
                    </Button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </Modal>
    </>
  );
}
