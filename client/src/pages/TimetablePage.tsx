import { loadPages } from "../lib/loadPages";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Copy,
  Download,
  Edit3,
  LayoutGrid,
  ListTodo,
  MapPin,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
  UserRound,
} from "lucide-react";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Badge } from "../components/ui/Badge";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Modal } from "../components/ui/Modal";
import api from "../lib/api";
import { useAuth } from "../hooks";
import { cn } from "../utils";
import {
  WeeklyTimetable,
  demoWeek,
  type Period,
  type QuickAddSlot,
} from "../components/workspace/WeeklyTimetable";
import {
  addMinutesToTime,
  findLiveFormConflicts,
  getPeriodDisplay,
  getSubjectTint,
  groupAndAnalyzeTimetable,
  timetableToCsv,
  type TimetablePeriodItem,
} from "../components/workspace/timetableHelpers";
import { useUIStore } from "../store/uiStore";

const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

type TimetableForm = {
  academicYearId: string;
  classId: string;
  sectionId: string;
  subjectId: string;
  teacherId: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  roomNumber: string;
  periodLabel: string;
};

const EMPTY_FORM: TimetableForm = {
  academicYearId: "",
  classId: "",
  sectionId: "",
  subjectId: "",
  teacherId: "",
  dayOfWeek: "1",
  startTime: "09:00",
  endTime: "09:45",
  roomNumber: "",
  periodLabel: "Period 1",
};

function todayIsoDayNumber(): number {
  const jsDay = new Date().getDay();
  return jsDay === 0 ? 7 : jsDay;
}

function currentClockHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

export default function TimetablePage() {
  const [demo, setDemo] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "agenda">("grid");
  const todayDay = useMemo(() => todayIsoDayNumber(), []);
  const [agendaDay, setAgendaDay] = useState<number>(todayDay);
  const queryClient = useQueryClient();
  const { user, hasPermission } = useAuth();
  const canWrite = hasPermission("timetable:write");
  const addToast = useUIStore((state) => state.addToast);

  const [academicYearId, setAcademicYearId] = useState("");
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [dayOfWeek, setDayOfWeek] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Period | null>(null);
  const [form, setForm] = useState<TimetableForm>(EMPTY_FORM);

  const { data: years } = useQuery({
    queryKey: ["academicYears", "timetable"],
    queryFn: async () => (await api.get("/academic-years")).data,
  });

  const { data: classes } = useQuery({
    queryKey: ["classes", "timetable"],
    enabled: canWrite,
    queryFn: ({ signal }) => loadPages("/academics/classes", undefined, signal),
  });

  const { data: filterSections } = useQuery({
    queryKey: ["sections", "timetable-filter", classId],
    enabled: canWrite && !!classId,
    queryFn: async () => (await api.get(`/academics/sections?classId=${classId}`)).data,
  });

  const { data: formSections } = useQuery({
    queryKey: ["sections", "timetable-form", form.classId],
    enabled: canWrite && !!form.classId,
    queryFn: async () => (await api.get(`/academics/sections?classId=${form.classId}`)).data,
  });

  const { data: subjects } = useQuery({
    queryKey: ["subjects", "timetable", form.classId],
    enabled: canWrite && !!form.classId,
    queryFn: async () => (await api.get(`/academics/subjects?classId=${form.classId}`)).data,
  });

  const { data: teachers } = useQuery({
    queryKey: ["teachers", "timetable"],
    enabled: canWrite,
    queryFn: ({ signal }) => loadPages("/teachers", new URLSearchParams({ status: "active" }), signal),
  });

  const {
    data: timetableData,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["timetable", academicYearId, classId, sectionId, teacherId, dayOfWeek],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ limit: "100" });
      if (academicYearId) params.set("academicYearId", academicYearId);
      if (classId) params.set("classId", classId);
      if (sectionId) params.set("sectionId", sectionId);
      if (teacherId) params.set("teacherId", teacherId);
      if (dayOfWeek) params.set("dayOfWeek", dayOfWeek);
      return loadPages("/timetable", params, signal);
    },
  });

  const entries: TimetablePeriodItem[] = useMemo(() => timetableData?.data || [], [timetableData?.data]);

  const analytics = useMemo(() => groupAndAnalyzeTimetable(DAYS, entries), [entries]);
  const demoAnalytics = useMemo(
    () =>
      groupAndAnalyzeTimetable(
        DAYS,
        demoWeek.flatMap((d) => d.entries as TimetablePeriodItem[]),
      ),
    [],
  );

  const activeStats = demo
    ? {
        periodCount: 30,
        hoursLabel: `${(demoAnalytics.totalMinutes / 60).toFixed(1)}h`,
        conflicts: 0,
        rooms: demoAnalytics.uniqueRooms,
      }
    : {
        periodCount: entries.length,
        hoursLabel: `${(analytics.totalMinutes / 60).toFixed(1)}h`,
        conflicts: analytics.conflictCount,
        rooms: analytics.uniqueRooms,
      };

  const liveWarnings = useMemo(
    () =>
      findLiveFormConflicts(entries, {
        editingId,
        academicYearId: form.academicYearId,
        dayOfWeek: Number(form.dayOfWeek),
        startTime: form.startTime,
        endTime: form.endTime,
        classId: form.classId,
        sectionId: form.sectionId,
        teacherId: form.teacherId,
        roomNumber: form.roomNumber,
      }),
    [entries, editingId, form],
  );

  const closeModal = () => {
    setModalOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const createMutation = useMutation({
    mutationFn: (payload: TimetableForm) =>
      api.post("/timetable", {
        ...payload,
        sectionId: payload.sectionId || undefined,
        roomNumber: payload.roomNumber || undefined,
        periodLabel: payload.periodLabel || undefined,
        dayOfWeek: Number(payload.dayOfWeek),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["timetable"] });
      addToast("Timetable period scheduled.", "success");
      closeModal();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: TimetableForm }) =>
      api.patch(`/timetable/${id}`, {
        ...payload,
        sectionId: payload.sectionId || null,
        roomNumber: payload.roomNumber,
        periodLabel: payload.periodLabel,
        dayOfWeek: Number(payload.dayOfWeek),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["timetable"] });
      addToast("Timetable period updated.", "success");
      closeModal();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/timetable/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["timetable"] });
      setDeleteTarget(null);
      addToast("Timetable period removed.", "success");
    },
    onError: () => addToast("Unable to delete this period.", "error"),
  });

  const moveMutation = useMutation({
    mutationFn: ({ id, day }: { id: string; day: number }) => api.patch(`/timetable/${id}`, { dayOfWeek: day }),
    onSuccess: (_, { day }) => {
      queryClient.invalidateQueries({ queryKey: ["timetable"] });
      addToast(`Period moved to ${DAYS[day - 1]}.`, "success");
    },
    onError: (e: unknown) => {
      const err = e as { response?: { data?: { error?: string; message?: string } } } | undefined;
      addToast(err?.response?.data?.error || err?.response?.data?.message || "Unable to move this period.", "error");
    },
  });

  const currentYearDefault =
    academicYearId || years?.data?.find((year: { _id: string; isCurrent?: boolean }) => year.isCurrent)?._id || "";

  const openCreate = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      academicYearId: currentYearDefault,
      classId,
      sectionId,
      teacherId,
      dayOfWeek: dayOfWeek || String(viewMode === "agenda" ? agendaDay : 1),
    });
    createMutation.reset();
    updateMutation.reset();
    setModalOpen(true);
  };

  const openQuickAdd = (slot: QuickAddSlot) => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      academicYearId: currentYearDefault,
      classId,
      sectionId,
      teacherId,
      dayOfWeek: String(slot.day),
      startTime: slot.startTime,
      endTime: slot.endTime,
      periodLabel: slot.periodLabel || EMPTY_FORM.periodLabel,
    });
    createMutation.reset();
    updateMutation.reset();
    setModalOpen(true);
  };

  const openEdit = (item: any) => {
    setEditingId(item._id);
    setForm({
      academicYearId: item.academicYearId?._id || item.academicYearId || "",
      classId: item.classId?._id || item.classId || "",
      sectionId: item.sectionId?._id || item.sectionId || "",
      subjectId: item.subjectId?._id || item.subjectId || "",
      teacherId: item.teacherId?._id || item.teacherId || "",
      dayOfWeek: String(item.dayOfWeek),
      startTime: item.startTime,
      endTime: item.endTime,
      roomNumber: item.roomNumber || "",
      periodLabel: item.periodLabel || "",
    });
    createMutation.reset();
    updateMutation.reset();
    setModalOpen(true);
  };

  const openDuplicate = (item: any) => {
    const nextDay = item.dayOfWeek ? (Number(item.dayOfWeek) % 5) + 1 : 1;
    setEditingId(null);
    setForm({
      academicYearId: item.academicYearId?._id || item.academicYearId || currentYearDefault,
      classId: item.classId?._id || item.classId || "",
      sectionId: item.sectionId?._id || item.sectionId || "",
      subjectId: item.subjectId?._id || item.subjectId || "",
      teacherId: item.teacherId?._id || item.teacherId || "",
      dayOfWeek: String(nextDay),
      startTime: item.startTime,
      endTime: item.endTime,
      roomNumber: item.roomNumber || "",
      periodLabel: item.periodLabel || "",
    });
    createMutation.reset();
    updateMutation.reset();
    setModalOpen(true);
  };

  const formIssue =
    !form.academicYearId || !form.classId || !form.subjectId || !form.teacherId
      ? "Select an academic year, class, subject and teacher."
      : !form.startTime || !form.endTime || form.startTime >= form.endTime
        ? "Choose an end time after the start time."
        : "";

  const saveEntry = () => {
    if (formIssue) return;
    if (editingId) updateMutation.mutate({ id: editingId, payload: form });
    else createMutation.mutate(form);
  };

  function handleExportCsv() {
    const exportEntries = demo ? (demoWeek.flatMap((d) => d.entries) as TimetablePeriodItem[]) : entries;
    const csv = timetableToCsv(DAYS, exportEntries);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = demo ? "demo-timetable.csv" : "school-timetable.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function clearFilters() {
    setAcademicYearId("");
    setClassId("");
    setSectionId("");
    setTeacherId("");
    setDayOfWeek("");
  }

  const hasFilters = Boolean(academicYearId || classId || sectionId || teacherId || dayOfWeek);
  const title =
    user?.role === "student"
      ? "My timetable"
      : user?.role === "teacher"
        ? "My teaching timetable"
        : "Timetable & Schedule Studio";
  const saving = createMutation.isPending || updateMutation.isPending;

  const displayedGrouped = demo
    ? demoWeek
    : analytics.grouped.filter((day) => !dayOfWeek || Number(dayOfWeek) === day.day);

  const selectedAgendaGroup = displayedGrouped.find((d) => d.day === agendaDay) || displayedGrouped[0];
  const nowClock = currentClockHHMM();

  return (
    <div className="space-y-6 pb-8">
      <section className="rounded-2xl bg-primary-950 px-5 py-6 text-white sm:px-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-slate-200">
              <CalendarClock className="h-3.5 w-3.5" />
              Weekly Scheduling Studio
            </div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
              {demo
                ? "Class 8 A · Interactive sample weekly timetable"
                : isLoading
                  ? "Loading schedule…"
                  : isError
                    ? "Schedule unavailable right now."
                    : `${entries.length} scheduled periods across ${analytics.teacherLoads.length || "configured"} active assignments.`}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <p className="text-xs text-slate-400">Periods</p>
              <p className="mt-1 text-xl font-semibold">{activeStats.periodCount}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <p className="text-xs text-slate-400">Weekly hours</p>
              <p className="mt-1 text-xl font-semibold">{activeStats.hoursLabel}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <p className="text-xs text-slate-400">Clashes</p>
              <p className={cn("mt-1 text-xl font-semibold", activeStats.conflicts > 0 ? "text-amber-300" : "text-emerald-300")}>
                {activeStats.conflicts === 0 ? "Clear" : activeStats.conflicts}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <p className="text-xs text-slate-400">Rooms</p>
              <p className="mt-1 text-xl font-semibold">{activeStats.rooms}</p>
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 print:hidden">
          <div className="inline-flex rounded-xl bg-white/10 p-1">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                viewMode === "grid" ? "bg-white text-primary-950" : "text-slate-200 hover:bg-white/10",
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Weekly matrix
            </button>
            <button
              type="button"
              onClick={() => setViewMode("agenda")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                viewMode === "agenda" ? "bg-white text-primary-950" : "text-slate-200 hover:bg-white/10",
              )}
            >
              <ListTodo className="h-3.5 w-3.5" />
              Day timeline
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleExportCsv}
              className="border-white/20 bg-white/10 text-white hover:bg-white/20"
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              Export CSV
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => window.print()}
              className="border-white/20 bg-white/10 text-white hover:bg-white/20"
            >
              <Printer className="mr-1.5 h-3.5 w-3.5" />
              Print
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-pressed={demo}
              onClick={() => setDemo(!demo)}
              className="border-white/20 bg-white/10 text-white hover:bg-white/20"
            >
              {demo ? "School timetable" : "View demo"}
            </Button>
            {canWrite && !demo && (
              <Button type="button" size="sm" onClick={openCreate}>
                <Plus className="mr-1.5 h-4 w-4" />
                Add period
              </Button>
            )}
          </div>
        </div>
      </section>

      {canWrite && !demo && (
        <Card className="print:hidden">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">Schedule filters</h2>
              {hasFilters && (
                <Button type="button" size="sm" variant="ghost" onClick={clearFilters}>
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Reset filters
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
              <Select
                label="Academic year"
                value={academicYearId}
                onChange={(e) => setAcademicYearId(e.target.value)}
              >
                <option value="">All years</option>
                {years?.data?.map((item: any) => (
                  <option key={item._id} value={item._id}>
                    {item.name}
                    {item.isCurrent ? " (Current)" : ""}
                  </option>
                ))}
              </Select>
              <Select
                label="Class"
                value={classId}
                onChange={(e) => {
                  setClassId(e.target.value);
                  setSectionId("");
                }}
              >
                <option value="">All classes</option>
                {classes?.data?.map((item: any) => (
                  <option key={item._id} value={item._id}>
                    {item.displayName}
                  </option>
                ))}
              </Select>
              <Select
                label="Section"
                value={sectionId}
                onChange={(e) => setSectionId(e.target.value)}
                disabled={!classId}
              >
                <option value="">All sections</option>
                {filterSections?.data?.map((item: any) => (
                  <option key={item._id} value={item._id}>
                    {item.name}
                  </option>
                ))}
              </Select>
              <Select label="Teacher" value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
                <option value="">All teachers</option>
                {teachers?.data?.map((item: any) => (
                  <option key={item._id} value={item._id}>
                    {item.firstName} {item.lastName}
                  </option>
                ))}
              </Select>
              <Select label="Day" value={dayOfWeek} onChange={(e) => setDayOfWeek(e.target.value)}>
                <option value="">All days</option>
                {DAYS.map((day, i) => (
                  <option key={day} value={i + 1}>
                    {day}
                  </option>
                ))}
              </Select>
            </div>

            {analytics.teacherLoads.length > 0 && (
              <div className="border-t border-slate-100 pt-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Teacher weekly load (click to filter)
                </p>
                <div className="flex flex-wrap gap-2">
                  {analytics.teacherLoads.slice(0, 8).map((load) => {
                    const active = teacherId === load.teacherId;
                    return (
                      <button
                        key={load.teacherId}
                        type="button"
                        onClick={() => setTeacherId(active ? "" : load.teacherId)}
                        className={cn(
                          "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                          active
                            ? "border-primary-600 bg-primary-600 text-white"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white",
                        )}
                      >
                        <span>{load.teacherName}</span>
                        <span className={cn("rounded-full px-1.5 py-0.5 text-[10px]", active ? "bg-white/20 text-white" : "bg-slate-200 text-slate-700")}>
                          {load.periods}p · {(load.minutes / 60).toFixed(1)}h
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {!demo && isError ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Unable to load the timetable.{" "}
          <Button size="sm" variant="outline" className="ml-2" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : viewMode === "grid" ? (
        <WeeklyTimetable
          key={demo ? "demo" : "school"}
          loading={!demo && isLoading}
          todayDayOfWeek={todayDay}
          grouped={displayedGrouped}
          enabled={!demo && canWrite && !moveMutation.isPending && !deleteMutation.isPending}
          onMove={(item, day) => moveMutation.mutate({ id: item._id, day })}
          onEdit={openEdit}
          onDuplicate={openDuplicate}
          onQuickAdd={openQuickAdd}
          onDelete={(item) => setDeleteTarget(item)}
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {displayedGrouped.map((d) => {
              const active = selectedAgendaGroup?.day === d.day;
              const isToday = d.day === todayDay;
              return (
                <button
                  key={d.day}
                  type="button"
                  onClick={() => setAgendaDay(d.day)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors",
                    active
                      ? "border-primary-600 bg-primary-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                  )}
                >
                  <span>{d.name}</span>
                  <span className={cn("rounded-full px-1.5 py-0.5 text-xs", active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600")}>
                    {d.entries.length}
                  </span>
                  {isToday && !active && <span className="h-2 w-2 rounded-full bg-emerald-500" title="Today" />}
                </button>
              );
            })}
          </div>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    {selectedAgendaGroup?.name || "Selected day"} schedule
                    {selectedAgendaGroup?.day === todayDay && (
                      <Badge variant="success" className="ml-2">
                        Today
                      </Badge>
                    )}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedAgendaGroup?.entries.length || 0} period(s) scheduled
                  </p>
                </div>
                {canWrite && !demo && selectedAgendaGroup && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      openQuickAdd({
                        day: selectedAgendaGroup.day,
                        startTime: "09:00",
                        endTime: "09:45",
                        periodLabel: `Period ${selectedAgendaGroup.entries.length + 1}`,
                      })
                    }
                  >
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    Add to {selectedAgendaGroup.name}
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {!selectedAgendaGroup?.entries.length ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-sm text-slate-500">
                  No periods scheduled on {selectedAgendaGroup?.name}.
                </div>
              ) : (
                selectedAgendaGroup.entries.map((item) => {
                  const { subjectName, teacherName: teacher, classLabel: cls } = getPeriodDisplay(item);
                  const tint = getSubjectTint(subjectName);
                  const happeningNow =
                    selectedAgendaGroup.day === todayDay && item.startTime <= nowClock && nowClock < item.endTime;

                  return (
                    <div
                      key={item._id}
                      className={cn(
                        "flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between",
                        happeningNow ? "border-emerald-400 bg-emerald-50/70 ring-1 ring-emerald-400/50" : "border-slate-200 bg-white",
                      )}
                    >
                      <div className="flex items-start gap-4">
                        <div className="min-w-[96px] rounded-xl bg-slate-100 px-3 py-2 text-center">
                          <p className="text-xs font-bold tabular-nums text-slate-900">
                            {item.startTime}–{item.endTime}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">{item.periodLabel || "Lesson"}</p>
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={cn("h-2.5 w-2.5 rounded-full", tint.dot)} />
                            <h3 className="font-semibold text-slate-900">
                              {subjectName || "Subject unavailable"}
                            </h3>
                            {cls && <Badge variant="default">{cls}</Badge>}
                            {happeningNow && <Badge variant="success">Live now</Badge>}
                            {Boolean(item.conflicts?.length) && (
                              <Badge variant="warning">Overlap: {item.conflicts?.join(", ")}</Badge>
                            )}
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-4 text-xs text-slate-600">
                            {teacher && (
                              <span className="inline-flex items-center gap-1">
                                <UserRound className="h-3.5 w-3.5 text-slate-400" />
                                {teacher}
                              </span>
                            )}
                            {item.roomNumber && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                                Room {item.roomNumber}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {canWrite && !demo && (
                        <div className="flex shrink-0 items-center gap-1 print:hidden">
                          <Button type="button" size="sm" variant="ghost" onClick={() => openEdit(item)}>
                            <Edit3 className="mr-1 h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button type="button" size="sm" variant="ghost" onClick={() => openDuplicate(item)}>
                            <Copy className="mr-1 h-3.5 w-3.5" />
                            Clone
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                            onClick={() => setDeleteTarget(item)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={closeModal}
        title={editingId ? "Edit timetable period" : "Schedule timetable period"}
        size="lg"
      >
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <Select
              label="Academic year"
              value={form.academicYearId}
              onChange={(e) => setForm({ ...form, academicYearId: e.target.value })}
            >
              <option value="">Select academic year</option>
              {years?.data?.map((item: any) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                </option>
              ))}
            </Select>

            <Select
              label="Day"
              value={form.dayOfWeek}
              onChange={(e) => setForm({ ...form, dayOfWeek: e.target.value })}
            >
              {DAYS.map((day, i) => (
                <option key={day} value={i + 1}>
                  {day}
                </option>
              ))}
            </Select>

            <Select
              label="Class"
              value={form.classId}
              onChange={(e) => setForm({ ...form, classId: e.target.value, sectionId: "", subjectId: "" })}
            >
              <option value="">Select class</option>
              {classes?.data?.map((item: any) => (
                <option key={item._id} value={item._id}>
                  {item.displayName}
                </option>
              ))}
            </Select>

            <Select
              label="Section (optional)"
              value={form.sectionId}
              onChange={(e) => setForm({ ...form, sectionId: e.target.value })}
              disabled={!form.classId}
            >
              <option value="">All sections</option>
              {formSections?.data?.map((item: any) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                </option>
              ))}
            </Select>

            <Select
              label="Subject"
              value={form.subjectId}
              onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
              disabled={!form.classId}
            >
              <option value="">Select subject</option>
              {subjects?.data?.map((item: any) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                </option>
              ))}
            </Select>

            <Select
              label="Teacher"
              value={form.teacherId}
              onChange={(e) => setForm({ ...form, teacherId: e.target.value })}
            >
              <option value="">Select teacher</option>
              {teachers?.data?.map((item: any) => (
                <option key={item._id} value={item._id}>
                  {item.firstName} {item.lastName}
                </option>
              ))}
            </Select>

            <Input
              label="Start time"
              type="time"
              value={form.startTime}
              onChange={(e) => setForm({ ...form, startTime: e.target.value })}
            />

            <div>
              <Input
                label="End time"
                type="time"
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
              />
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  <Clock3 className="h-3 w-3" />
                  Quick duration:
                </span>
                {[35, 40, 45, 60].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setForm({ ...form, endTime: addMinutesToTime(form.startTime, mins) })}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                  >
                    {mins}m
                  </button>
                ))}
              </div>
            </div>

            <Input
              label="Period label (optional)"
              value={form.periodLabel}
              onChange={(e) => setForm({ ...form, periodLabel: e.target.value })}
              placeholder="Period 1"
            />

            <Input
              label="Room (optional)"
              value={form.roomNumber}
              onChange={(e) => setForm({ ...form, roomNumber: e.target.value })}
              placeholder="Room 101"
            />
          </div>

          {formIssue ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
              {formIssue}
            </div>
          ) : liveWarnings.length > 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Schedule clash detected in loaded periods
              </div>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-xs">
                {liveWarnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>Ready to save · No clashes detected in loaded schedule.</span>
            </div>
          )}

          {(createMutation.isError || updateMutation.isError) && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700" role="alert">
              {((createMutation.error || updateMutation.error) as any)?.response?.data?.error ||
                ((createMutation.error || updateMutation.error) as any)?.response?.data?.message ||
                "Unable to save this period. Please try again."}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <Button variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button onClick={saveEntry} disabled={saving || !!formIssue}>
              <Save className="mr-2 h-4 w-4" />
              {saving ? "Saving..." : editingId ? "Update period" : "Save period"}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete timetable period"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Remove{" "}
            <span className="font-semibold text-slate-900">
              {(deleteTarget ? getPeriodDisplay(deleteTarget).subjectName : "") || "this period"} ({deleteTarget?.startTime}–{deleteTarget?.endTime})
            </span>{" "}
            from the schedule?
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget._id)}
            >
              {deleteMutation.isPending ? "Removing…" : "Delete period"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
