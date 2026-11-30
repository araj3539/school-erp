import { useState } from "react";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";

export interface Period {
  _id: string;
  startTime: string;
  endTime: string;
  periodLabel?: string;
  subjectId?: { name?: string };
  classId?: { displayName?: string };
  sectionId?: { name?: string };
  teacherId?: { firstName?: string; lastName?: string };
  roomNumber?: string;
  conflicts?: string[];
}
type Day = { name: string; day: number; entries: Period[] };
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
    startTime,
    endTime,
    periodLabel: `Period ${p + 1}`,
    subjectId: { name: lessons[(d + p) % lessons.length] },
    classId: { displayName: "Class 8" },
    sectionId: { name: "A" },
    roomNumber: "204",
  })),
}));

export function WeeklyTimetable({
  grouped,
  loading,
  enabled,
  onEdit,
  onDelete,
  onMove,
}: {
  grouped: Day[];
  loading: boolean;
  enabled: boolean;
  onEdit: (p: Period) => void;
  onDelete: (p: Period) => void;
  onMove: (p: Period, day: number) => void;
}) {
  const [selection, setSelection] = useState<{
    day: number;
    slot: string;
  } | null>(null);
  const rows = new Map<
    string,
    {
      start: string;
      end: string;
      number?: string;
      cells: Map<number, Period[]>;
    }
  >();
  for (const day of grouped)
    for (const p of day.entries) {
      const number = /^\s*(?:period\s*)?(\d+)\s*$/i.exec(
        p.periodLabel ?? "",
      )?.[1];
      const key = number
        ? "period-" + Number(number)
        : p.startTime + "-" + p.endTime;
      const row = rows.get(key) ?? {
        start: p.startTime,
        end: p.endTime,
        number,
        cells: new Map<number, Period[]>(),
      };
      if (p.startTime < row.start) row.start = p.startTime;
      row.cells.set(day.day, [...(row.cells.get(day.day) ?? []), p]);
      rows.set(key, row);
    }
  const sorted = [...rows].sort(([, a], [, b]) =>
    a.number && b.number
      ? Number(a.number) - Number(b.number)
      : a.start.localeCompare(b.start),
  );
  const selectedDay = grouped.find((d) => d.day === selection?.day);
  const selected =
    selection && rows.get(selection.slot)?.cells.get(selection.day);
  if (loading) return <p role="status">Loading timetable…</p>;
  if (!rows.size)
    return (
      <p className="rounded-lg border p-6 text-sm text-slate-600">
        No periods match this timetable.
      </p>
    );
  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-sm text-slate-800">
          <caption className="sr-only">
            Weekly timetable by period and day
          </caption>
          <thead className="bg-slate-100">
            <tr>
              <th scope="col" className="sticky left-0 z-10 bg-slate-100 p-3">
                Period
              </th>
              {grouped.map((d) => (
                <th
                  key={d.day}
                  scope="col"
                  className="min-w-28 border-l p-3 font-semibold"
                >
                  {d.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map(([key, row], i) => (
              <tr key={key} className="border-t">
                <th
                  scope="row"
                  className="sticky left-0 min-w-24 bg-slate-50 p-3 font-semibold"
                >
                  {row.number ?? i + 1}
                </th>
                {grouped.map((d) => {
                  const periods = row.cells.get(d.day) ?? [];
                  const first = periods[0];
                  return (
                    <td
                      key={d.day}
                      className="border-l align-top"
                      onDragOver={(e) => {
                        if (enabled) e.preventDefault();
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const id = e.dataTransfer.getData(
                          "application/x-school-period",
                        );
                        const source = grouped.find((day) =>
                          day.entries.some((p) => p._id === id),
                        );
                        const p = source?.entries.find((p) => p._id === id);
                        if (
                          enabled &&
                          p &&
                          source?.day !== d.day &&
                          row.cells.get(source!.day)?.includes(p)
                        )
                          onMove(p, d.day);
                      }}
                    >
                      {first ? (
                        <button
                          type="button"
                          draggable={enabled && periods.length === 1}
                          onDragStart={(e) =>
                            e.dataTransfer.setData(
                              "application/x-school-period",
                              first._id,
                            )
                          }
                          onClick={() =>
                            setSelection({ day: d.day, slot: key })
                          }
                          className="block w-full p-3 text-left hover:bg-sky-50 focus-visible:ring-2"
                        >
                          <span className="block font-medium">
                            {periods.length === 1
                              ? first.subjectId?.name || "Subject unavailable"
                              : `${periods.length} scheduled lessons`}
                          </span>
                          <span className="text-xs tabular-nums text-slate-600">
                            {first.startTime}–{first.endTime}
                            {periods.some(
                              (p) =>
                                p.startTime !== first.startTime ||
                                p.endTime !== first.endTime,
                            )
                              ? " · varies"
                              : ""}
                          </span>
                          {periods.some((p) => p.conflicts?.length) && (
                            <span className="block text-xs text-amber-800">
                              Overlap
                            </span>
                          )}
                        </button>
                      ) : (
                        <span
                          className="block p-3 text-slate-400"
                          aria-label="No period"
                        >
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
        title={selectedDay?.name ?? "Period details"}
        onClose={() => setSelection(null)}
      >
        {selected?.map((p) => (
          <article key={p._id} className="border-b py-3 last:border-0">
            <h3 className="font-semibold">
              {p.subjectId?.name || "Subject unavailable"}
            </h3>
            <p className="text-sm text-slate-600">
              {[
                p.periodLabel,
                p.startTime + "–" + p.endTime,
                [p.classId?.displayName, p.sectionId?.name]
                  .filter(Boolean)
                  .join(" "),
                [p.teacherId?.firstName, p.teacherId?.lastName]
                  .filter(Boolean)
                  .join(" "),
                p.roomNumber && "Room " + p.roomNumber,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {Boolean(p.conflicts?.length) && (
              <p className="text-sm text-amber-800">
                Overlap: {p.conflicts?.join(", ")}
              </p>
            )}
            {enabled && (
              <div className="mt-2 flex gap-2">
                <Button
                  size="sm"
                  onClick={() => {
                    setSelection(null);
                    onEdit(p);
                  }}
                >
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setSelection(null);
                    onDelete(p);
                  }}
                >
                  Delete
                </Button>
              </div>
            )}
          </article>
        ))}
      </Modal>
    </>
  );
}
