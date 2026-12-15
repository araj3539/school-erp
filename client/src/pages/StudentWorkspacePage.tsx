import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import {
  ArrowRight,
  Award,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  GraduationCap,
  MapPin,
  Megaphone,
  Sparkles,
  Trophy,
  UserRound,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Modal } from "../components/ui/Modal";
import { SpringNumber } from "../components/motion/SpringNumber";
import { SpotlightCard } from "../components/motion/SpotlightCard";
import { StaggerGroup, StaggerItem } from "../components/motion/StaggerReveal";
import {
  classifyPeriodState,
  computeAttendanceHealth,
  computeFeePaymentProgress,
  getTimeOfDayGreeting,
  summarizePortalResults,
} from "../components/portal/portalHelpers";
import { classifyHomeworkDueState } from "../components/homework/homeworkHelpers";
import { STATUS_META_MAP, type AttendanceStatus } from "../components/attendance/attendanceHelpers";
import api from "../lib/api";
import { useAuth } from "../hooks";
import { cn, formatCurrency, formatDate, localCalendarDate } from "../utils";

const QUICK_LINKS = [
  { label: "Attendance", to: "/portal-attendance", icon: CalendarCheck2 },
  { label: "Homework", to: "/homework", icon: ClipboardList },
  { label: "Results", to: "/portal-results", icon: Award },
  { label: "Fees & UPI", to: "/portal-fees", icon: CreditCard },
  { label: "Timetable", to: "/portal-timetable", icon: CalendarClock },
  { label: "Notices", to: "/portal-notices", icon: Megaphone },
] as const;

export default function StudentWorkspacePage() {
  const { user } = useAuth();
  const [readingNotice, setReadingNotice] = useState<any | null>(null);
  const today = useMemo(() => localCalendarDate(), []);
  const greeting = useMemo(() => getTimeOfDayGreeting(), []);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["portal", "student", "workspace"],
    queryFn: async () => (await api.get("/portal/student/workspace")).data,
    enabled: Boolean(user),
  });

  const latestResults = useMemo(() => (data?.latestResults ?? []) as any[], [data?.latestResults]);
  const resultSummary = useMemo(
    () =>
      summarizePortalResults(
        latestResults.map((r: any) => ({
          _id: r._id,
          examName: r.examId?.name || "Exam",
          percentage: Number(r.percentage || 0),
          grade: r.grade,
          outcome: r.result,
        })),
      ),
    [latestResults],
  );

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div className="h-44 animate-pulse rounded-3xl bg-slate-200" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="font-semibold text-rose-700">Unable to load your student workspace.</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => refetch()}>
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }

  const student = data?.student;
  const fee = data?.fees?.summary ?? { totalDue: 0, paid: 0, balance: 0, overdue: 0 };
  const feeProgress = computeFeePaymentProgress(fee.totalDue, fee.paid);
  const attendanceRate = data?.summary?.attendanceRate ?? 0;
  const attendanceHealth = computeAttendanceHealth(
    (data?.summary?.attendanceTotal ?? 0) > 0 ? attendanceRate : null,
  );
  const latest = latestResults[0] ?? null;
  const todayClasses = (data?.todayClasses ?? []) as any[];
  const upcomingHomework = (data?.upcomingHomework ?? []) as any[];
  const upcomingExams = (data?.upcomingExams ?? []) as any[];
  const recentAttendance = (data?.recentAttendance ?? []) as any[];
  const notices = (data?.notices ?? []) as any[];

  return (
    <div className="space-y-6">
      {/* 2030 Holographic Hero Banner */}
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
                Student OS
              </span>
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-cyan-300/90">
                {data?.academicYear?.name || "Current academic year"}
              </span>
            </div>
            <h1 className="font-display mt-3 flex items-center gap-2.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              <Sparkles className="h-5 w-5 shrink-0 text-cyan-300" aria-hidden="true" />
              <span>
                {greeting},{" "}
                <span className="bg-gradient-to-r from-cyan-300 via-teal-200 to-indigo-300 bg-clip-text text-transparent">
                  {student?.firstName || "student"}
                </span>
              </span>
            </h1>
            <p className="mt-1.5 font-mono text-xs text-slate-300">
              {student?.classId?.displayName || "Class not assigned"}
              {student?.sectionId?.name ? ` · Section ${student.sectionId.name}` : ""}
              {student?.admissionNo ? ` · ID ${student.admissionNo}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {student?._id && (
              <Link
                to={`/students/${student._id}`}
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-white backdrop-blur-md transition hover:border-cyan-300/50 hover:bg-white/20"
              >
                <UserRound className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                My Profile
              </Link>
            )}
            <Link
              to="/portal-timetable"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-teal-300 px-4 py-2 text-xs font-bold text-slate-950 shadow-[0_8px_22px_-6px_rgba(34,211,238,0.55)] transition hover:brightness-110"
            >
              <CalendarClock className="h-4 w-4" aria-hidden="true" />
              Full Timetable
            </Link>
          </div>
        </div>

        {/* Quick Portal Jump Strip */}
        <div className="relative z-10 mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {QUICK_LINKS.map(({ label, to, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="group flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2.5 text-xs font-semibold text-slate-200 backdrop-blur-md transition hover:-translate-y-0.5 hover:border-cyan-300/40 hover:bg-white/15 hover:text-white"
            >
              <span className="flex items-center gap-2 truncate">
                <Icon className="h-3.5 w-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </span>
              <ArrowRight className="h-3 w-3 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </motion.section>

      {/* Spotlight KPI Deck with Staggered Reveal */}
      <StaggerGroup
        ariaLabel="Your key numbers"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StaggerItem>
          <SpotlightCard className="h-full p-5 transition-transform duration-200 hover:-translate-y-0.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Attendance</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={attendanceRate} formatter={(v) => `${Math.round(v)}%`} />
                </p>
                <div className="mt-2 flex items-center gap-1.5">
                  <Badge variant={attendanceHealth.variant}>{attendanceHealth.label}</Badge>
                </div>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600">
                <CheckCircle2 className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>

        <StaggerItem>
          <SpotlightCard className="h-full p-5 transition-transform duration-200 hover:-translate-y-0.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Homework Due</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={upcomingHomework.length} />
                </p>
                <p className="mt-1.5 text-xs text-slate-500">Next 14 days</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-600">
                <ClipboardList className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>

        <StaggerItem>
          <SpotlightCard className="h-full p-5 transition-transform duration-200 hover:-translate-y-0.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Fee Balance</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  <SpringNumber value={Number(fee.balance || 0)} formatter={(v) => formatCurrency(Math.round(v))} />
                </p>
                <p className="mt-1.5 text-xs text-slate-500">
                  {fee.overdue > 0 ? `${formatCurrency(fee.overdue)} overdue` : `${feeProgress.percentPaid}% paid`}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/12 text-amber-600">
                <CreditCard className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>

        <StaggerItem>
          <SpotlightCard className="h-full p-5 transition-transform duration-200 hover:-translate-y-0.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Latest Result</p>
                <p className="font-display mt-1.5 text-3xl font-bold text-slate-950 tabular-nums">
                  {latest ? (
                    <SpringNumber value={Number(latest.percentage || 0)} formatter={(v) => `${v.toFixed(1)}%`} />
                  ) : (
                    "—"
                  )}
                </p>
                <p className="mt-1.5 text-xs text-slate-500">
                  {latest ? `Grade ${latest.grade} · ${latest.examId?.name || "Published"}` : "No published results"}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-600">
                <Trophy className="h-5 w-5" />
              </div>
            </div>
          </SpotlightCard>
        </StaggerItem>
      </StaggerGroup>

      {/* Main Content Grid with Staggered Reveal */}
      <StaggerGroup className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        {/* Today's Live Timetable */}
        <StaggerItem>
          <Card className="h-full">
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-950">Today&apos;s timetable</h2>
                <p className="text-xs text-slate-500">Live schedule with active period tracking</p>
              </div>
              <Link to="/portal-timetable" className="font-mono text-[11px] font-bold text-primary-700 hover:underline">
                Weekly view →
              </Link>
            </CardHeader>
            <CardContent>
              {todayClasses.length ? (
                <div className="space-y-2.5">
                  {todayClasses.map((item: any, index: number) => {
                    const state = classifyPeriodState(item.startTime, item.endTime);
                    const teacherName = item.teacherId
                      ? `${item.teacherId.firstName || ""} ${item.teacherId.lastName || ""}`.trim()
                      : "Faculty";
                    return (
                      <div
                        key={`${item._id || index}`}
                        className={cn(
                          "flex items-center justify-between gap-4 rounded-xl border px-4 py-3 transition",
                          state === "current"
                            ? "border-cyan-400/50 bg-primary-50/70 shadow-sm"
                            : state === "completed"
                              ? "border-slate-200/60 bg-slate-50/50 opacity-75"
                              : "border-slate-200/80 bg-white/80",
                        )}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-sm font-bold text-slate-900">
                              {item.subjectId?.name || "Subject"}
                            </p>
                            {state === "current" && (
                              <Badge variant="success" className="gap-1.5">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                Live now
                              </Badge>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {teacherName}
                            {item.roomNumber ? (
                              <span className="ml-2 inline-flex items-center gap-0.5">
                                <MapPin className="h-3 w-3" /> Room {item.roomNumber}
                              </span>
                            ) : null}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-700">
                          {item.startTime}–{item.endTime}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="py-6 text-center text-sm text-slate-500">No classes are scheduled today.</p>
              )}
            </CardContent>
          </Card>
        </StaggerItem>

        {/* Upcoming Homework */}
        <StaggerItem>
          <Card className="h-full">
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-950">Upcoming homework</h2>
                <p className="text-xs text-slate-500">Assignments due over the next 2 weeks</p>
              </div>
              <Link to="/homework" className="font-mono text-[11px] font-bold text-primary-700 hover:underline">
                All work →
              </Link>
            </CardHeader>
            <CardContent>
              {upcomingHomework.length ? (
                <div className="space-y-2.5">
                  {upcomingHomework.slice(0, 6).map((item: any) => {
                    const state = classifyHomeworkDueState(item.dueDate, today);
                    return (
                      <div
                        key={item._id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/40 px-3.5 py-3 transition hover:border-primary-400/50 hover:bg-white"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">{item.title}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {item.subjectId?.name || "Subject"}
                            {item.attachments?.length ? ` · ${item.attachments.length} file(s)` : ""}
                          </p>
                        </div>
                        <Badge
                          variant={
                            state === "overdue"
                              ? "danger"
                              : state === "due_today"
                                ? "warning"
                                : state === "due_soon"
                                  ? "info"
                                  : "secondary"
                          }
                        >
                          Due {item.dueDate}
                        </Badge>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="py-6 text-center text-sm text-slate-500">You are all caught up.</p>
              )}
            </CardContent>
          </Card>
        </StaggerItem>

        {/* Recent Attendance & Streak */}
        <StaggerItem>
          <Card className="h-full">
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-950">Attendance snapshot</h2>
                <p className="text-xs text-slate-500">
                  {data?.summary?.attendancePresent ?? 0} present out of {data?.summary?.attendanceTotal ?? 0} days
                </p>
              </div>
              <Link to="/portal-attendance" className="font-mono text-[11px] font-bold text-primary-700 hover:underline">
                30-day log →
              </Link>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-600">Current attendance rate</span>
                  <span className="font-mono font-bold text-slate-900">{attendanceRate}%</span>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      attendanceRate >= 85
                        ? "bg-gradient-to-r from-emerald-500 to-teal-400"
                        : attendanceRate >= 75
                          ? "bg-gradient-to-r from-amber-500 to-yellow-400"
                          : "bg-gradient-to-r from-rose-500 to-red-400",
                    )}
                    style={{ width: `${Math.min(100, attendanceRate)}%` }}
                  />
                </div>
              </div>

              {recentAttendance.length > 0 ? (
                <div className="grid grid-cols-7 gap-2">
                  {recentAttendance.slice(0, 7).map((row: any) => {
                    const status = (row.records?.find(
                      (record: any) => String(record.studentId) === String(student?._id),
                    )?.status ?? "present") as AttendanceStatus;
                    const meta = STATUS_META_MAP[status];
                    return (
                      <div
                        key={String(row._id)}
                        className="flex flex-col items-center rounded-xl border border-slate-200/80 bg-white/80 p-2 text-center"
                      >
                        <span className="font-mono text-[10px] font-medium text-slate-400">
                          {new Date(row.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                        </span>
                        <span
                          className={cn(
                            "mt-1.5 inline-flex h-7 w-7 items-center justify-center rounded-lg border text-xs font-bold",
                            meta?.cellClass ?? "border-slate-200 bg-slate-100 text-slate-700",
                          )}
                        >
                          {meta?.short ?? "—"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-slate-500">No recent attendance days logged.</p>
              )}
            </CardContent>
          </Card>
        </StaggerItem>

        {/* Academic Results & Fee Summary */}
        <StaggerItem>
          <Card className="h-full">
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-950">Academic progress &amp; fees</h2>
                <p className="text-xs text-slate-500">Published exam scores and tuition progress</p>
              </div>
              <Link to="/portal-results" className="font-mono text-[11px] font-bold text-primary-700 hover:underline">
                Report cards →
              </Link>
            </CardHeader>
            <CardContent className="space-y-5">
              {resultSummary.trend.length > 0 ? (
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-600">Exam score trend (%)</span>
                    <Badge variant="info">Avg {resultSummary.averagePercentage}%</Badge>
                  </div>
                  <div className="h-36">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={resultSummary.trend} margin={{ top: 4, right: 6, left: -24, bottom: 0 }}>
                        <defs>
                          <linearGradient id="studentScoreBarGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.95} />
                            <stop offset="100%" stopColor="#6366f1" stopOpacity={0.78} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                        <Tooltip formatter={(val) => [`${val}%`, "Score"]} />
                        <Bar dataKey="percentage" fill="url(#studentScoreBarGrad)" radius={[8, 8, 2, 2]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300/70 p-4 text-center text-xs text-slate-500">
                  No published exam results yet.
                </div>
              )}

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Fee Status</p>
                  <Link to="/portal-fees" className="font-mono text-[11px] font-bold text-primary-700 hover:underline">
                    Pay / View →
                  </Link>
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <p className="font-display text-xl font-bold text-slate-950 tabular-nums">{formatCurrency(fee.balance)}</p>
                  <p className="text-xs text-slate-500">
                    Paid {formatCurrency(fee.paid)} / {formatCurrency(fee.totalDue)}
                  </p>
                </div>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200/70">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all"
                    style={{ width: `${feeProgress.percentPaid}%` }}
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </StaggerItem>

        {/* Upcoming Exams & Important Notices */}
        <StaggerItem className="xl:col-span-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-primary-600" aria-hidden="true" />
                <h2 className="font-display text-base font-bold text-slate-950">School notices &amp; upcoming exams</h2>
              </div>
              <Link to="/portal-notices" className="font-mono text-[11px] font-bold text-primary-700 hover:underline">
                All notices →
              </Link>
            </CardHeader>
            <CardContent className="grid gap-5 lg:grid-cols-2">
              <div>
                <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Announcements</p>
                {notices.length ? (
                  <div className="space-y-2">
                    {notices.slice(0, 5).map((item: any) => (
                      <button
                        key={item._id}
                        type="button"
                        onClick={() => setReadingNotice(item)}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white/80 px-3.5 py-2.5 text-left transition hover:border-primary-400/50 hover:bg-white"
                      >
                        <span className="truncate text-sm font-semibold text-slate-900">{item.title}</span>
                        <Badge
                          variant={
                            item.priority === "urgent"
                              ? "danger"
                              : item.priority === "high"
                                ? "warning"
                                : "info"
                          }
                          className="capitalize"
                        >
                          {item.priority || "normal"}
                        </Badge>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No current notices.</p>
                )}
              </div>

              <div>
                <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Published Exams</p>
                {upcomingExams.length ? (
                  <div className="space-y-2">
                    {upcomingExams.map((exam: any) => (
                      <div
                        key={exam._id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/50 px-3.5 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <GraduationCap className="h-4 w-4 shrink-0 text-primary-600" />
                          <span className="truncate text-sm font-semibold text-slate-900">{exam.name}</span>
                        </div>
                        <span className="shrink-0 font-mono text-xs font-medium text-slate-500">
                          {exam.startDate ? formatDate(exam.startDate) : "Scheduled"}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No upcoming published exams.</p>
                )}
              </div>
            </CardContent>
          </Card>
        </StaggerItem>
      </StaggerGroup>

      {/* Notice Reader Modal */}
      <Modal
        isOpen={Boolean(readingNotice)}
        onClose={() => setReadingNotice(null)}
        title={readingNotice?.title || "Notice"}
        size="md"
      >
        {readingNotice && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Badge variant="info" className="capitalize">
                {readingNotice.priority || "normal"}
              </Badge>
              {readingNotice.publishAt && (
                <span className="text-xs text-slate-500">Published {formatDate(readingNotice.publishAt)}</span>
              )}
            </div>
            <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">
              {readingNotice.message || readingNotice.content || "No additional message body."}
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
