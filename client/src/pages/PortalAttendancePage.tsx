import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import {
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  Clock3,
  UserCheck,
  UserRound,
  UserX,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { SpringNumber } from "../components/motion/SpringNumber";
import { computeAttendanceHealth } from "../components/portal/portalHelpers";
import { STATUS_META_MAP, type AttendanceStatus } from "../components/attendance/attendanceHelpers";
import api from "../lib/api";
import { cn } from "../utils";

const DAY_RANGES = [7, 30, 60, 90] as const;

const labels: Record<string, string> = {
  present: "Present",
  absent: "Absent",
  late: "Late",
  half_day: "Half day",
  on_leave: "On leave",
  not_recorded: "Not recorded",
};

export default function PortalAttendancePage() {
  const [params] = useSearchParams();
  const childId = params.get("childId") || "";
  const [days, setDays] = useState<(typeof DAY_RANGES)[number]>(30);
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["portal", "attendance", childId, days],
    queryFn: async () =>
      (
        await api.get(
          `/portal/attendance?days=${days}${childId ? `&childId=${encodeURIComponent(childId)}` : ""}`,
        )
      ).data,
  });

  const records = useMemo(() => (data?.records ?? []) as any[], [data?.records]);
  const filteredRecords = useMemo(
    () => (statusFilter === "all" ? records : records.filter((r) => r.status === statusFilter)),
    [records, statusFilter],
  );

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div className="h-32 animate-pulse rounded-3xl bg-slate-200" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="font-semibold text-rose-700">Unable to load attendance.</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => refetch()}>
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { student, counts, attendanceRate } = data;
  const health = computeAttendanceHealth(attendanceRate);

  const statusIcon = (status: string) =>
    status === "present" ? (
      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
    ) : status === "late" ? (
      <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
    ) : (
      <CircleAlert className="h-3.5 w-3.5" aria-hidden="true" />
    );

  return (
    <div className="space-y-6">
      <header className="rounded-3xl bg-primary-950 px-6 py-7 text-white sm:px-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10">
              <UserRound className="h-6 w-6 text-primary-300" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary-300">Attendance History</p>
              <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
                {student.firstName} {student.lastName}
              </h1>
              <p className="mt-1 text-sm text-primary-100/80">
                {student.class}
                {student.section ? ` · Section ${student.section}` : ""}
                {student.admissionNo ? ` · ${student.admissionNo}` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 rounded-xl bg-white/10 p-1" role="group" aria-label="Time window">
            {DAY_RANGES.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-bold transition",
                  days === d ? "bg-primary-200 text-primary-950" : "text-primary-100 hover:bg-white/10",
                )}
              >
                {d}d
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Attendance Rate</p>
              <Badge variant={health.variant}>{health.label}</Badge>
            </div>
            <p className="mt-2 text-3xl font-bold text-slate-950">
              {attendanceRate === null ? "—" : <SpringNumber value={attendanceRate} formatter={(v) => `${Math.round(v)}%`} />}
            </p>
            <p className="mt-1 text-xs text-slate-500">Last {days} days</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-start justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Present</p>
              <p className="mt-2 text-2xl font-bold text-emerald-700">
                <SpringNumber value={counts.present} />
              </p>
              <p className="mt-1 text-xs text-slate-500">Full days attended</p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <UserCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-start justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-rose-700">Absent</p>
              <p className="mt-2 text-2xl font-bold text-rose-700">
                <SpringNumber value={counts.absent} />
              </p>
              <p className="mt-1 text-xs text-slate-500">Missed school days</p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <UserX className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-start justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">Late / Half / Leave</p>
              <p className="mt-2 text-2xl font-bold text-amber-700">
                <SpringNumber value={counts.late + counts.halfDay + (counts.onLeave ?? 0)} />
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {counts.late}L · {counts.halfDay}HD · {counts.onLeave ?? 0}OL
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Clock3 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Visual Strip */}
      {records.length > 0 && (
        <Card>
          <CardHeader>
            <h2 className="text-sm font-bold text-slate-900">Visual Attendance Strip</h2>
            <p className="text-xs text-slate-500">Newest to oldest recorded sessions</p>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-1.5">
              {records.slice(0, 30).map((item: any) => {
                const meta = STATUS_META_MAP[item.status as AttendanceStatus];
                return (
                  <div
                    key={item.date}
                    title={`${new Date(item.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}: ${labels[item.status] || item.status}`}
                    className={cn(
                      "flex h-9 w-10 flex-col items-center justify-center rounded-lg border text-[10px] font-bold",
                      meta ? meta.cellClass : "border-slate-200 bg-slate-50 text-slate-500",
                    )}
                  >
                    <span>{new Date(item.date).getDate()}</span>
                    <span className="text-[9px] leading-none">{meta?.short ?? "—"}</span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Daily Log */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-primary-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-950">Daily Record ({filteredRecords.length})</h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {["all", "present", "absent", "late", "half_day", "on_leave"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs font-semibold transition",
                  statusFilter === st
                    ? "border-primary-600 bg-primary-600 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                )}
              >
                {st === "all" ? "All" : labels[st]}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {filteredRecords.length ? (
            <div className="divide-y divide-slate-100">
              {filteredRecords.map((item: any) => (
                <div key={item.date} className="flex items-center justify-between gap-4 py-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {new Date(item.date).toLocaleDateString("en-IN", {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                    {item.remark && <p className="mt-0.5 text-xs text-slate-500">{item.remark}</p>}
                  </div>
                  <Badge
                    variant={
                      item.status === "present"
                        ? "success"
                        : item.status === "absent"
                          ? "danger"
                          : item.status === "not_recorded"
                            ? "default"
                            : "warning"
                    }
                  >
                    <span className="mr-1 inline-flex">{statusIcon(item.status)}</span>
                    {labels[item.status] || item.status}
                  </Badge>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-slate-500">
              No attendance entries match the selected range and status filter.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
