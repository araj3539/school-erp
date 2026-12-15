import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  Bell,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  GraduationCap,
  MapPin,
  Search,
  Sparkles,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Badge } from "../components/ui/Badge";
import { SpringNumber } from "../components/motion/SpringNumber";
import { SpotlightCard } from "../components/motion/SpotlightCard";
import { StaggerGroup, StaggerItem } from "../components/motion/StaggerReveal";
import {
  ATTENDANCE_STATUS_OPTIONS,
  shiftCalendarDate,
  summarizeAttendanceDraft,
  type AttendanceStatus,
} from "../components/attendance/attendanceHelpers";
import { getTimeOfDayGreeting } from "../components/portal/portalHelpers";
import api, { getApiErrorMessage } from "../lib/api";
import { useAuth } from "../hooks";
import { useUIStore } from "../store/uiStore";
import { cn, localCalendarDate } from "../utils";

type Student = {
  _id: string;
  admissionNo: string;
  firstName: string;
  lastName: string;
  classId: string | { _id: string; displayName: string };
  sectionId?: string | { _id: string; name: string };
};
type Section = { _id: string; name: string; classId: string };
type AttendanceRecord = { studentId: string; status: AttendanceStatus; remark?: string };
type WorkspaceData = {
  teacher: { _id: string; firstName: string; lastName: string };
  academicYear?: { _id: string; name: string };
  date: string;
  assignedClasses: { _id: string; displayName: string; sectionIds: string[] }[];
  assignedSections: Section[];
  assignedStudents: Student[];
  todayTimetable: any[];
  attendance: { _id: string; classId: any; sectionId: any; records: AttendanceRecord[] }[];
  homework: any[];
  notifications: any[];
  unreadNotifications: number;
};

function id(value: unknown) {
  return typeof value === "string" ? value : (value as { _id?: string })?._id ?? "";
}
function label(value: unknown, fallback: string) {
  return typeof value === "object" && value !== null
    ? (value as { displayName?: string; name?: string }).displayName ??
        (value as { name?: string }).name ??
        fallback
    : fallback;
}
function formatShortDate(value: string) {
  const dt = new Date(value);
  return Number.isNaN(dt.getTime()) ? value : dt.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export default function TeacherWorkspacePage() {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const addToast = useUIStore((state) => state.addToast);
  const canReadMarks = hasPermission("marks:read");

  const todayStr = useMemo(() => localCalendarDate(), []);
  const greeting = useMemo(() => getTimeOfDayGreeting(), []);
  const [date, setDate] = useState(todayStr);
  const [selectedClass, setSelectedClass] = useState("");
  const [selectedSection, setSelectedSection] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [draft, setDraft] = useState<Record<string, { status: AttendanceStatus; remark: string }>>({});

  const { data, isLoading, isError, refetch } = useQuery<WorkspaceData>({
    queryKey: ["teacher", "workspace", date],
    queryFn: async () => (await api.get(`/portal/teacher/workspace?date=${encodeURIComponent(date)}`)).data,
  });

  const teacherExamsQuery = useQuery({
    queryKey: ["teacher", "marks-exams"],
    enabled: canReadMarks,
    queryFn: async () => (await api.get("/portal/teacher/marks")).data,
  });

  const sections = useMemo(
    () => (data?.assignedSections ?? []).filter((section) => id(section.classId) === selectedClass),
    [data, selectedClass],
  );
  const students = useMemo(
    () =>
      (data?.assignedStudents ?? []).filter(
        (student) => id(student.classId) === selectedClass && id(student.sectionId) === selectedSection,
      ),
    [data, selectedClass, selectedSection],
  );
  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        `${s.firstName} ${s.lastName}`.toLowerCase().includes(q) ||
        s.admissionNo.toLowerCase().includes(q),
    );
  }, [students, studentSearch]);

  const existingAttendance = useMemo(
    () =>
      (data?.attendance ?? []).find(
        (item) => id(item.classId) === selectedClass && id(item.sectionId) === selectedSection,
      ) ?? null,
    [data, selectedClass, selectedSection],
  );
  const hasExistingAttendance = Boolean(existingAttendance);
  const currentPeriod = useMemo(
    () => data?.todayTimetable?.find((item) => item.workspaceState === "current"),
    [data],
  );
  const nextPeriod = useMemo(
    () => data?.todayTimetable?.find((item) => item.workspaceState === "upcoming"),
    [data],
  );
  const draftSummary = useMemo(() => summarizeAttendanceDraft(draft), [draft]);
  const teacherExams = (teacherExamsQuery.data?.data ?? []) as any[];

  useEffect(() => {
    if (!selectedClass && data?.assignedClasses?.length) setSelectedClass(data.assignedClasses[0]._id);
  }, [data, selectedClass]);

  useEffect(() => {
    if (!selectedClass) return;
    setSelectedSection((current) =>
      sections.some((item) => item._id === current) ? current : sections[0]?._id ?? "",
    );
  }, [selectedClass, sections]);

  useEffect(() => {
    const existing = new Map<string, AttendanceRecord>(
      (existingAttendance?.records ?? []).map((record) => [id(record.studentId), record]),
    );
    setDraft(
      Object.fromEntries(
        students.map((student) => {
          const record = existing.get(student._id);
          return [student._id, { status: record?.status ?? "present", remark: record?.remark ?? "" }];
        }),
      ),
    );
  }, [students, existingAttendance, date]);

  const saveMutation = useMutation({
    mutationFn: () =>
      api.post("/attendance", {
        date,
        classId: selectedClass,
        sectionId: selectedSection,
        records: students.map((student) => ({
          studentId: student._id,
          status: draft[student._id]?.status ?? "present",
          ...(draft[student._id]?.remark?.trim() ? { remark: draft[student._id].remark.trim() } : {}),
        })),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["teacher", "workspace"] });
      addToast("Class attendance submitted successfully.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to save attendance."), "error"),
  });

  const markAll = (status: AttendanceStatus) => {
    if (hasExistingAttendance || saveMutation.isPending) return;
    setDraft((prev) =>
      Object.fromEntries(
        students.map((s) => [s._id, { ...(prev[s._id] ?? { status: "present", remark: "" }), status }]),
      ),
    );
  };

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div className="h-40 animate-pulse rounded-3xl bg-slate-200" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
          <p className="font-semibold text-rose-700">Unable to load your teaching workspace.</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => refetch()}>
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* 2030 Holographic Teacher Hero Banner */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden rounded-3xl bg-primary-950 px-6 py-7 text-white sm:px-8"
      >
        <div
          aria-hidden="true"
          className="animate-orbit-slow pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full border border-cyan-400/20"
        >
          <span className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-300 shadow-[0_0_12px_#22d3ee]" />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 right-20 h-48 w-48 rounded-full bg-indigo-500/20 blur-[70px]"
        />

        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-200">
                <span className="telemetry-dot" />
                Faculty Deck
              </span>
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-cyan-300/90">
                {data.academicYear?.name || "Current session"}
              </span>
            </div>
            <h1 className="font-display mt-3 flex items-center gap-2.5 text-2xl font-bold tracking-tight sm:text-3xl">
              <Sparkles className="h-5 w-5 shrink-0 text-cyan-300" aria-hidden="true" />
              <span>
                {greeting},{" "}
                <span className="bg-gradient-to-r from-cyan-300 via-teal-200 to-indigo-300 bg-clip-text text-transparent">
                  {data.teacher.firstName}
                </span>
              </span>
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Live timetable, one-tap class roll call, upcoming homework, and authorized exam grading in one command
              view.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex items-center gap-1.5 rounded-2xl border border-white/15 bg-white/10 p-1.5 backdrop-blur-md">
              <button
                type="button"
                aria-label="Previous day"
                onClick={() => setDate((d) => shiftCalendarDate(d, -1))}
                className="rounded-lg p-1.5 text-cyan-200 transition hover:bg-white/15 hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <input
                aria-label="Working date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="rounded-lg bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 outline-none"
              />
              <button
                type="button"
                aria-label="Next day"
                onClick={() => setDate((d) => shiftCalendarDate(d, 1))}
                className="rounded-lg p-1.5 text-cyan-200 transition hover:bg-white/15 hover:text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              {date !== todayStr && (
                <button
                  type="button"
                  onClick={() => setDate(todayStr)}
                  className="rounded-lg bg-gradient-to-r from-cyan-400 to-teal-300 px-2.5 py-1.5 text-xs font-bold text-slate-950"
                >
                  Today
                </button>
              )}
            </div>
          </div>
        </div>
      </motion.section>

      {/* Spotlight KPI Deck with Staggered Reveal */}
      <StaggerGroup className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { icon: Clock3, label: "Periods Today", value: data.todayTimetable.length, tone: "bg-cyan-500/12 text-cyan-600" },
          { icon: Users, label: "Assigned Classes", value: data.assignedClasses.length, tone: "bg-indigo-500/12 text-indigo-600" },
          { icon: BookOpen, label: "Homework Due Soon", value: data.homework.length, tone: "bg-amber-500/12 text-amber-600" },
          { icon: Bell, label: "Unread Notices", value: data.unreadNotifications, tone: "bg-rose-500/12 text-rose-600" },
        ].map(({ icon: Icon, label: text, value, tone }) => (
          <StaggerItem key={text}>
            <SpotlightCard className="h-full p-5 transition-transform duration-200 hover:-translate-y-0.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">{text}</p>
                  <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                    <SpringNumber value={value} />
                  </p>
                </div>
                <div className={cn("flex h-10 w-10 items-center justify-center rounded-xl", tone)}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>
            </SpotlightCard>
          </StaggerItem>
        ))}
      </StaggerGroup>

      {/* Live Period Spotlight Cards */}
      {(currentPeriod || nextPeriod) && (
        <StaggerGroup className="grid gap-4 sm:grid-cols-2">
          {currentPeriod && (
            <StaggerItem>
              <SpotlightCard className="h-full border-cyan-400/45 bg-primary-50/50 p-4">
                <div className="flex items-center justify-between">
                  <Badge variant="success" className="gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Live Now
                  </Badge>
                  <span className="font-mono text-xs font-bold text-primary-800">
                    {currentPeriod.startTime}–{currentPeriod.endTime}
                  </span>
                </div>
                <p className="font-display mt-2 text-base font-bold text-slate-950">
                  {currentPeriod.subjectId?.name ?? "Subject"}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  {label(currentPeriod.classId, "Class")}
                  {currentPeriod.sectionId?.name ? ` · Section ${currentPeriod.sectionId.name}` : ""}
                  {currentPeriod.roomNumber ? ` · Room ${currentPeriod.roomNumber}` : ""}
                </p>
              </SpotlightCard>
            </StaggerItem>
          )}
          {nextPeriod && (
            <StaggerItem>
              <SpotlightCard className="h-full p-4">
                <div className="flex items-center justify-between">
                  <Badge variant="info">Up Next</Badge>
                  <span className="font-mono text-xs font-bold text-slate-600">
                    {nextPeriod.startTime}–{nextPeriod.endTime}
                  </span>
                </div>
                <p className="font-display mt-2 text-base font-bold text-slate-950">
                  {nextPeriod.subjectId?.name ?? "Subject"}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  {label(nextPeriod.classId, "Class")}
                  {nextPeriod.sectionId?.name ? ` · Section ${nextPeriod.sectionId.name}` : ""}
                  {nextPeriod.roomNumber ? ` · Room ${nextPeriod.roomNumber}` : ""}
                </p>
              </SpotlightCard>
            </StaggerItem>
          )}
        </StaggerGroup>
      )}

      {/* Main Split Workspace */}
      <StaggerGroup className="grid gap-6 xl:grid-cols-[0.95fr_1.35fr]">
        {/* Left Rail: Timetable, Homework, Exams, Notifications */}
        <StaggerItem className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-slate-950">Today’s Timetable</h2>
                <p className="font-mono text-[11px] text-slate-500">Periods for {date}</p>
              </div>
              <Link to="/portal-timetable" className="font-mono text-[11px] font-bold text-primary-700 hover:underline">
                Full week →
              </Link>
            </CardHeader>
            <CardContent>
              {data.todayTimetable.length ? (
                <div className="space-y-2.5">
                  {data.todayTimetable.map((item: any) => (
                    <div
                      key={item._id}
                      className={cn(
                        "rounded-xl border p-3.5 transition",
                        item.workspaceState === "current"
                          ? "border-cyan-400/50 bg-primary-50/60"
                          : "border-slate-200/80 bg-white/80",
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900">{item.subjectId?.name ?? "Subject"}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {label(item.classId, "Class")}
                            {item.sectionId?.name ? ` · Sec ${item.sectionId.name}` : ""}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-700">
                          {item.startTime}–{item.endTime}
                        </span>
                      </div>
                      {item.roomNumber && (
                        <p className="mt-2 inline-flex items-center gap-1 text-xs text-slate-500">
                          <MapPin className="h-3 w-3" /> Room {item.roomNumber}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-4 text-sm text-slate-500">No periods assigned for this date.</p>
              )}
            </CardContent>
          </Card>

          {/* Authorized Exams & Grading Queue */}
          {canReadMarks && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-primary-600" />
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-950">Assigned Assessments</h2>
                    <p className="text-xs text-slate-500">Exams scoped to your classes &amp; subjects</p>
                  </div>
                </div>
                <Badge variant="info">{teacherExams.length}</Badge>
              </CardHeader>
              <CardContent>
                {teacherExamsQuery.isLoading ? (
                  <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
                ) : teacherExams.length ? (
                  <div className="space-y-2.5">
                    {teacherExams.slice(0, 5).map((exam: any) => (
                      <div
                        key={exam._id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/40 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">{exam.name}</p>
                          <p className="text-xs text-slate-500">
                            {label(exam.classId, "Class")} · {exam.subjects?.length ?? 0} subject(s)
                          </p>
                        </div>
                        <Badge variant={exam.status === "published" ? "success" : "warning"}>{exam.status}</Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-3 text-sm text-slate-500">No exams assigned for marking yet.</p>
                )}
              </CardContent>
            </Card>
          )}

          {/* Homework Action List */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-950">Homework Action List</h2>
                <p className="text-xs text-slate-500">Due in the next 7 days</p>
              </div>
              <Link
                to="/teacher-homework"
                className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-primary-700 hover:underline"
              >
                Manage <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </CardHeader>
            <CardContent>
              {data.homework.length ? (
                <div className="space-y-2.5">
                  {data.homework.slice(0, 6).map((item: any) => (
                    <div key={item._id} className="rounded-xl border border-slate-200/80 bg-white/75 p-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">{item.title}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {label(item.classId, "Class")}
                            {item.sectionId?.name ? ` · ${item.sectionId.name}` : ""}
                            {item.subjectId?.name ? ` · ${item.subjectId.name}` : ""}
                          </p>
                        </div>
                        <Badge variant="info">Due {formatShortDate(item.dueDate)}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-4 text-sm text-slate-500">No homework due in the next 7 days.</p>
              )}
            </CardContent>
          </Card>

          {/* Notices & Messages */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-950">Notices &amp; Messages</h2>
                <p className="text-xs text-slate-500">Latest in-app alerts</p>
              </div>
              <Link
                to="/notifications"
                className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-primary-700 hover:underline"
              >
                View all <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </CardHeader>
            <CardContent>
              {data.notifications.length ? (
                <div className="space-y-2.5">
                  {data.notifications.slice(0, 5).map((item: any) => (
                    <div
                      key={item._id}
                      className={cn(
                        "rounded-xl border p-3.5",
                        item.readAt ? "border-slate-200/80" : "border-cyan-400/40 bg-primary-50/40",
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <Bell className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                          <p className="mt-0.5 text-xs leading-5 text-slate-600">{item.message}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-4 text-sm text-slate-500">No recent messages.</p>
              )}
            </CardContent>
          </Card>
        </StaggerItem>

        {/* Right Panel: One-Tap Class Roll Call */}
        <StaggerItem>
          <Card className="h-fit">
            <CardHeader className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-950">Class Roll Call</h2>
                  <p className="font-mono text-[11px] text-slate-500">
                    Classes assigned to you as class teacher · {date}
                  </p>
                </div>
                <div className="flex w-full gap-2 sm:w-auto">
                  <Select
                    aria-label="Attendance class"
                    value={selectedClass}
                    onChange={(e) => {
                      setSelectedClass(e.target.value);
                      setSelectedSection("");
                      saveMutation.reset();
                    }}
                    className="min-w-0 flex-1 sm:w-44"
                  >
                    <option value="">Select class</option>
                    {data.assignedClasses.map((item) => (
                      <option key={item._id} value={item._id}>
                        {item.displayName}
                      </option>
                    ))}
                  </Select>
                  <Select
                    aria-label="Attendance section"
                    value={selectedSection}
                    onChange={(e) => {
                      setSelectedSection(e.target.value);
                      saveMutation.reset();
                    }}
                    disabled={!selectedClass}
                    className="min-w-0 flex-1 sm:w-32"
                  >
                    <option value="">Section</option>
                    {sections.map((item) => (
                      <option key={item._id} value={item._id}>
                        {item.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              {selectedClass && selectedSection && students.length > 0 && (
                <div className="flex flex-col gap-3 border-t border-slate-200/70 pt-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                    <Badge variant="success">{draftSummary.present} Present</Badge>
                    <Badge variant="danger">{draftSummary.absent} Absent</Badge>
                    <Badge variant="warning">
                      {draftSummary.late + draftSummary.halfDay + draftSummary.onLeave} Other
                    </Badge>
                  </div>
                  {!hasExistingAttendance && (
                    <div className="flex flex-wrap gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => markAll("present")}>
                        <UserCheck className="mr-1 h-3.5 w-3.5 text-emerald-600" />
                        All Present
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => markAll("absent")}>
                        <UserX className="mr-1 h-3.5 w-3.5 text-rose-600" />
                        All Absent
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </CardHeader>

            <CardContent className="space-y-4">
              {hasExistingAttendance && (
                <div className="rounded-xl border border-amber-400/40 bg-amber-500/12 px-4 py-3 text-xs font-medium text-amber-800">
                  Attendance has already been recorded for this class on {date}. Post-submission corrections require
                  school management authorization.
                </div>
              )}

              {selectedClass && selectedSection && students.length > 5 && (
                <Input
                  aria-label="Filter students"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Quick search student name or admission no..."
                  leftIcon={<Search className="h-4 w-4" />}
                />
              )}

              {!selectedClass || !selectedSection ? (
                <p className="py-10 text-center text-sm text-slate-500">Choose a class and section to mark attendance.</p>
              ) : students.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">No active students are assigned to this section.</p>
              ) : (
                <>
                  <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80">
                    {filteredStudents.map((student) => {
                      const current = draft[student._id] ?? { status: "present" as AttendanceStatus, remark: "" };
                      return (
                        <div key={student._id} className="space-y-2.5 p-3.5">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900">
                                {student.firstName} {student.lastName}
                              </p>
                              <p className="font-mono text-[11px] text-slate-500">{student.admissionNo}</p>
                            </div>
                            <div className="flex flex-wrap gap-1" role="group" aria-label={`Status for ${student.firstName}`}>
                              {ATTENDANCE_STATUS_OPTIONS.map((opt) => {
                                const active = current.status === opt.value;
                                return (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    disabled={hasExistingAttendance || saveMutation.isPending}
                                    aria-pressed={active}
                                    title={opt.label}
                                    onClick={() =>
                                      setDraft((prev) => ({
                                        ...prev,
                                        [student._id]: { ...current, status: opt.value },
                                      }))
                                    }
                                    className={cn(
                                      "inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-xs font-bold transition",
                                      active
                                        ? opt.activeClass
                                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                                      hasExistingAttendance && "cursor-not-allowed opacity-70",
                                    )}
                                  >
                                    {opt.short}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          <Input
                            aria-label={`Remark for ${student.firstName} ${student.lastName}`}
                            value={current.remark}
                            disabled={hasExistingAttendance || saveMutation.isPending}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                [student._id]: { ...current, remark: e.target.value },
                              }))
                            }
                            placeholder="Optional remark..."
                            className="h-8 text-xs"
                          />
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-2">
                    <span className="font-mono text-xs text-slate-500">
                      {students.length} student(s) · {draftSummary.attendanceRate}% effective attendance
                    </span>
                    <Button
                      onClick={() => saveMutation.mutate()}
                      loading={saveMutation.isPending}
                      disabled={hasExistingAttendance}
                    >
                      <CheckCircle2 className="mr-1.5 h-4 w-4" />
                      Mark Attendance
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </StaggerItem>
      </StaggerGroup>
    </div>
  );
}
