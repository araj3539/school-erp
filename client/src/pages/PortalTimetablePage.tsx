import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, Clock3, LayoutGrid, List, MapPin, UserRound } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import { classifyPeriodState, todayIsoWeekday } from "../components/portal/portalHelpers";
import api from "../lib/api";
import { useAuth } from "../hooks";
import { cn } from "../utils";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default function PortalTimetablePage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const childId = params.get("childId") || "";

  const todayDay = useMemo(() => todayIsoWeekday(), []);
  const [viewMode, setViewMode] = useState<"week" | "day">("week");
  const [selectedDay, setSelectedDay] = useState<number>(todayDay);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["portal-timetable", user?.role, childId],
    queryFn: async () =>
      (
        await api.get(
          `/portal/timetable${childId && user?.role === "parent" ? `?childId=${encodeURIComponent(childId)}` : ""}`,
        )
      ).data,
    enabled: Boolean(user),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-3xl bg-slate-200" />
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (isError) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="font-semibold text-rose-700">Timetable is unavailable right now.</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => refetch()}>
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }

  const entries = (data?.entries ?? []) as any[];
  const students = (data?.students ?? []) as any[];
  const selectedStudentId = childId || data?.selectedStudentId || "";
  const todayCount = entries.filter((e) => e.dayOfWeek === todayDay).length;
  const dayEntries = entries.filter((e) => e.dayOfWeek === selectedDay);

  return (
    <div className="space-y-6">
      <header className="rounded-3xl bg-primary-950 px-6 py-7 text-white sm:px-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10">
              <CalendarClock className="h-6 w-6 text-primary-300" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary-300">
                Weekly Schedule · {data?.academicYear?.name || "Current academic year"}
              </p>
              <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Timetable</h1>
              <p className="mt-1 text-sm text-primary-100/80">
                {entries.length} weekly period{entries.length === 1 ? "" : "s"} · {todayCount} scheduled today (
                {DAYS[todayDay - 1]})
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl bg-white/10 p-1">
            <button
              type="button"
              onClick={() => setViewMode("week")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition",
                viewMode === "week" ? "bg-primary-200 text-primary-950" : "text-primary-100 hover:bg-white/10",
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Full Week
            </button>
            <button
              type="button"
              onClick={() => setViewMode("day")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition",
                viewMode === "day" ? "bg-primary-200 text-primary-950" : "text-primary-100 hover:bg-white/10",
              )}
            >
              <List className="h-3.5 w-3.5" />
              Day Focus
            </button>
          </div>
        </div>
      </header>

      {user?.role === "parent" && students.length > 1 && (
        <Card>
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-sm font-bold text-slate-950">Selected child</h2>
            <div className="w-full sm:w-72">
              <label className="sr-only" htmlFor="timetable-child">
                Choose a child
              </label>
              <select
                id="timetable-child"
                value={selectedStudentId}
                onChange={(e) => setParams(e.target.value ? { childId: e.target.value } : {})}
                className="input h-9 text-xs"
              >
                <option value="">All children</option>
                {students.map((student: any) => (
                  <option key={student._id} value={student._id}>
                    {student.firstName} {student.lastName} · {student.class}
                    {student.section ? ` · ${student.section}` : ""}
                  </option>
                ))}
              </select>
            </div>
          </CardHeader>
        </Card>
      )}

      {entries.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <CalendarClock className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
            <p className="mt-3 font-semibold text-slate-900">No timetable entries yet</p>
            <p className="mt-1 text-sm text-slate-500">Your current academic-year schedule will appear here.</p>
          </CardContent>
        </Card>
      ) : viewMode === "day" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {DAYS.map((day, idx) => {
              const dayNum = idx + 1;
              const count = entries.filter((e) => e.dayOfWeek === dayNum).length;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(dayNum)}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-xs font-bold transition",
                    selectedDay === dayNum
                      ? "border-primary-600 bg-primary-600 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                  )}
                >
                  {day.slice(0, 3)}
                  {dayNum === todayDay ? " · Today" : ""} ({count})
                </button>
              );
            })}
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <h2 className="text-base font-bold text-slate-950">{DAYS[selectedDay - 1]}</h2>
              <Badge variant={selectedDay === todayDay ? "success" : "secondary"}>
                {dayEntries.length} period{dayEntries.length === 1 ? "" : "s"}
              </Badge>
            </CardHeader>
            <CardContent>
              {dayEntries.length ? (
                <div className="space-y-3">
                  {dayEntries.map((item: any) => {
                    const live = selectedDay === todayDay ? classifyPeriodState(item.startTime, item.endTime) : "upcoming";
                    return (
                      <article
                        key={item._id}
                        className={cn(
                          "flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between",
                          live === "current" ? "border-primary-300 bg-primary-50/70" : "border-slate-200 bg-white",
                        )}
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-slate-950">{item.subject}</p>
                            {item.periodLabel && <Badge variant="secondary">{item.periodLabel}</Badge>}
                            {live === "current" && <Badge variant="success">Live now</Badge>}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                            {item.teacher && (
                              <span className="inline-flex items-center gap-1">
                                <UserRound className="h-3.5 w-3.5" />
                                {item.teacher}
                              </span>
                            )}
                            {item.roomNumber && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5" />
                                Room {item.roomNumber}
                              </span>
                            )}
                            {item.class && (
                              <span>
                                {item.class}
                                {item.section ? ` · Sec ${item.section}` : ""}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-xs font-bold text-slate-800">
                          <Clock3 className="h-3.5 w-3.5 text-primary-600" />
                          {item.startTime}–{item.endTime}
                        </span>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <p className="py-8 text-center text-sm text-slate-500">No periods scheduled on {DAYS[selectedDay - 1]}.</p>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {DAYS.map((day, index) => {
            const dayNum = index + 1;
            const isToday = dayNum === todayDay;
            const list = entries.filter((item: any) => item.dayOfWeek === dayNum);
            return (
              <Card key={day} className={cn(isToday && "border-primary-300 ring-1 ring-primary-200")}>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h2 className="font-bold text-slate-950">{day}</h2>
                    {isToday && <Badge variant="success">Today</Badge>}
                  </div>
                  <span className="text-xs font-bold text-slate-400">{list.length}</span>
                </CardHeader>
                <CardContent>
                  {list.length ? (
                    <div className="space-y-2.5">
                      {list.map((item: any) => {
                        const live = isToday ? classifyPeriodState(item.startTime, item.endTime) : "upcoming";
                        return (
                          <article
                            key={item._id}
                            className={cn(
                              "rounded-xl border p-3.5",
                              live === "current"
                                ? "border-primary-300 bg-primary-50/70"
                                : "border-slate-200 bg-slate-50/40",
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-mono text-xs font-bold text-slate-800">
                                {item.startTime}–{item.endTime}
                              </p>
                              {live === "current" && <Badge variant="success">Live</Badge>}
                            </div>
                            <p className="mt-1 text-sm font-bold text-primary-800">
                              {item.subject}
                              {item.periodLabel ? ` · ${item.periodLabel}` : ""}
                            </p>
                            <div className="mt-2 space-y-1 text-xs text-slate-500">
                              {item.teacher && (
                                <p className="flex items-center gap-1.5">
                                  <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                                  {item.teacher}
                                </p>
                              )}
                              {item.roomNumber && (
                                <p className="flex items-center gap-1.5">
                                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                                  Room {item.roomNumber}
                                </p>
                              )}
                              {(user?.role === "parent" || user?.role === "teacher") && item.class && (
                                <p>
                                  {item.class}
                                  {item.section ? ` · Sec ${item.section}` : ""}
                                </p>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="py-4 text-sm text-slate-500">No periods scheduled.</p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
