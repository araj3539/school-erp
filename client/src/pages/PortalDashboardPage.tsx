import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Award,
  BriefcaseBusiness,
  CalendarCheck2,
  CalendarClock,
  ClipboardList,
  CreditCard,
  GraduationCap,
  HeartHandshake,
  Megaphone,
  Users,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { SpringNumber } from "../components/motion/SpringNumber";
import {
  classifyPeriodState,
  computeAttendanceHealth,
  getTimeOfDayGreeting,
} from "../components/portal/portalHelpers";
import api from "../lib/api";
import { useAuth } from "../hooks";
import { cn, formatDate } from "../utils";

export default function PortalDashboardPage() {
  const { user } = useAuth();
  const greeting = useMemo(() => getTimeOfDayGreeting(), []);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["portal", "dashboard", user?.role],
    queryFn: async () => (await api.get("/portal/dashboard")).data,
    enabled: Boolean(user),
  });

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div className="h-40 animate-pulse rounded-3xl bg-slate-200" />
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
          <p className="font-semibold text-rose-700">Unable to load your summary.</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => refetch()}>
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }

  const role = user?.role;
  const isTeacher = role === "teacher";
  const isStudent = role === "student";
  const isParent = role === "parent";

  const displayName = isTeacher
    ? data?.teacher?.firstName
    : isStudent
      ? data?.student?.firstName
      : "Parent";

  const quickActions = isTeacher
    ? [
        { label: "Teaching Workspace", to: "/teacher-workspace", icon: BriefcaseBusiness },
        { label: "Assign Homework", to: "/teacher-homework", icon: ClipboardList },
        { label: "Weekly Timetable", to: "/portal-timetable", icon: CalendarClock },
        { label: "School Notices", to: "/portal-notices", icon: Megaphone },
      ]
    : isParent
      ? [
          { label: "Family Workspace", to: "/parent-workspace", icon: HeartHandshake },
          { label: "Attendance", to: "/portal-attendance", icon: CalendarCheck2 },
          { label: "Fees & UPI", to: "/portal-fees", icon: CreditCard },
          { label: "Results", to: "/portal-results", icon: Award },
        ]
      : [
          { label: "Attendance", to: "/portal-attendance", icon: CalendarCheck2 },
          { label: "Homework", to: "/homework", icon: ClipboardList },
          { label: "Results", to: "/portal-results", icon: Award },
          { label: "Timetable", to: "/portal-timetable", icon: CalendarClock },
        ];

  const attendanceByChild = new Map<string, { rate: number; present: number; total: number }>(
    (data?.attendance ?? []).map((row: any) => [String(row.studentId), row]),
  );

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-primary-950 px-6 py-7 text-white sm:px-8">
        <div
          className="pointer-events-none absolute -right-14 -top-14 h-48 w-48 rounded-full border-[28px] border-primary-400/15"
          aria-hidden="true"
        />
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary-300">
              {isTeacher ? "Teaching today" : isStudent ? "Your school day" : "Family overview"} ·{" "}
              {data?.academicYear?.name || "Current academic year"}
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              {greeting}, {displayName || "there"}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-primary-100/80">
              {isTeacher
                ? "Your daily classes, class-teacher roll call status, and homework queue at a glance."
                : isParent
                  ? "Snapshot of every linked child’s attendance, upcoming homework, exams, and notices."
                  : "Everything you need for today’s classes, homework, and announcements."}
            </p>
          </div>
          {isTeacher && (
            <Link
              to="/teacher-workspace"
              className="inline-flex w-fit items-center gap-2 rounded-xl bg-primary-200 px-4 py-2.5 text-xs font-bold text-primary-950 transition hover:bg-white"
            >
              Open Teaching Workspace <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
          {isParent && (
            <Link
              to="/parent-workspace"
              className="inline-flex w-fit items-center gap-2 rounded-xl bg-primary-200 px-4 py-2.5 text-xs font-bold text-primary-950 transition hover:bg-white"
            >
              Open Family Workspace <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>

        <div className="relative z-10 mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {quickActions.map(({ label, to, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs font-semibold text-primary-100 transition hover:bg-white/15 hover:text-white"
            >
              <span className="flex items-center gap-2 truncate">
                <Icon className="h-4 w-4 shrink-0 text-primary-300" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>

      {/* Role KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {isTeacher && (
          <>
            <Stat label="Classes Today" value={data?.summary?.classesToday ?? 0} icon={CalendarClock} tone="bg-primary-50 text-primary-700" />
            <Stat label="Assigned Classes" value={data?.summary?.assignedClasses ?? 0} icon={Users} tone="bg-sky-50 text-sky-700" />
            <Stat label="Subjects" value={data?.summary?.assignedSubjects ?? 0} icon={GraduationCap} tone="bg-emerald-50 text-emerald-700" />
            <Stat label="Homework Due Soon" value={data?.homeworkAttention?.length ?? 0} icon={ClipboardList} tone="bg-amber-50 text-amber-700" />
          </>
        )}
        {isStudent && (
          <>
            <Stat label="Attendance" value={data?.summary?.attendanceRate ?? 0} suffix="%" icon={CalendarCheck2} tone="bg-emerald-50 text-emerald-700" />
            <Stat label="Present Days" value={data?.summary?.attendancePresent ?? 0} icon={Users} tone="bg-primary-50 text-primary-700" />
            <Stat label="Homework Ahead" value={data?.upcomingHomework?.length ?? 0} icon={ClipboardList} tone="bg-sky-50 text-sky-700" />
            <Stat label="Published Exams" value={data?.upcomingExams?.length ?? 0} icon={GraduationCap} tone="bg-amber-50 text-amber-700" />
          </>
        )}
        {isParent && (
          <>
            <Stat label="Linked Children" value={data?.children?.length ?? 0} icon={Users} tone="bg-primary-50 text-primary-700" />
            <Stat label="Homework Ahead" value={data?.upcomingHomework?.length ?? 0} icon={ClipboardList} tone="bg-sky-50 text-sky-700" />
            <Stat label="Published Exams" value={data?.upcomingExams?.length ?? 0} icon={GraduationCap} tone="bg-amber-50 text-amber-700" />
            <Stat label="Active Notices" value={data?.notices?.length ?? 0} icon={Megaphone} tone="bg-emerald-50 text-emerald-700" />
          </>
        )}
      </div>

      {/* Main Content Panels */}
      <div className="grid gap-6 xl:grid-cols-2">
        {isTeacher && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <h2 className="text-base font-bold text-slate-950">Today&apos;s Classes</h2>
              <Link to="/portal-timetable" className="text-xs font-bold text-primary-700 hover:underline">
                Timetable →
              </Link>
            </CardHeader>
            <CardContent>
              {(data?.todayClasses ?? []).length ? (
                <div className="space-y-2.5">
                  {data.todayClasses.map((item: any, idx: number) => {
                    const live = classifyPeriodState(item.startTime, item.endTime);
                    return (
                      <div
                        key={item._id || idx}
                        className={cn(
                          "flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3",
                          live === "current" ? "border-primary-300 bg-primary-50/70" : "border-slate-200 bg-white",
                        )}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-sm font-bold text-slate-900">
                              {item.subjectId?.name || "Subject"}
                            </p>
                            {live === "current" && <Badge variant="success">Live</Badge>}
                          </div>
                          <p className="text-xs text-slate-500">
                            {item.classId?.displayName || "Class"}
                            {item.sectionId?.name ? ` · Sec ${item.sectionId.name}` : ""}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-xs font-bold text-slate-700">
                          {item.startTime}–{item.endTime}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="py-6 text-sm text-slate-500">No classes are scheduled today.</p>
              )}
            </CardContent>
          </Card>
        )}

        {isParent && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <h2 className="text-base font-bold text-slate-950">Your Children</h2>
              <Link to="/parent-workspace" className="text-xs font-bold text-primary-700 hover:underline">
                Action center →
              </Link>
            </CardHeader>
            <CardContent>
              {(data?.children ?? []).length ? (
                <div className="space-y-3">
                  {data.children.map((child: any) => {
                    const att = attendanceByChild.get(String(child._id));
                    const health = computeAttendanceHealth(att && att.total > 0 ? att.rate : null);
                    return (
                      <Link
                        key={child._id}
                        to={`/parent-workspace?childId=${encodeURIComponent(child._id)}`}
                        className="block rounded-xl border border-slate-200 bg-slate-50/50 p-4 transition hover:border-primary-300 hover:bg-white"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-slate-950">
                              {child.firstName} {child.lastName}
                            </p>
                            <p className="text-xs text-slate-500">
                              {child.classId?.displayName || "Class"}
                              {child.sectionId?.name ? ` · Sec ${child.sectionId.name}` : ""}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant={health.variant}>
                              {att ? `${att.rate}% attendance` : "No log"}
                            </Badge>
                            <ArrowRight className="h-4 w-4 text-slate-400" />
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <p className="py-6 text-sm text-slate-500">No linked children found.</p>
              )}
            </CardContent>
          </Card>
        )}

        {isStudent && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <h2 className="text-base font-bold text-slate-950">Upcoming Homework</h2>
              <Link to="/homework" className="text-xs font-bold text-primary-700 hover:underline">
                View all →
              </Link>
            </CardHeader>
            <CardContent>
              {(data?.upcomingHomework ?? []).length ? (
                <div className="divide-y divide-slate-100">
                  {data.upcomingHomework.map((item: any) => (
                    <div key={item._id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{item.title}</p>
                        <p className="text-xs text-slate-500">{item.subjectId?.name || "Subject"}</p>
                      </div>
                      <Badge variant="info">Due {item.dueDate}</Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-6 text-sm text-slate-500">No upcoming homework.</p>
              )}
            </CardContent>
          </Card>
        )}

        {/* Important Notices */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-primary-600" aria-hidden="true" />
              <h2 className="text-base font-bold text-slate-950">Important Notices</h2>
            </div>
            <Link to="/portal-notices" className="text-xs font-bold text-primary-700 hover:underline">
              All notices →
            </Link>
          </CardHeader>
          <CardContent>
            {(data?.notices ?? []).length ? (
              <div className="divide-y divide-slate-100">
                {data.notices.map((item: any) => (
                  <div key={item._id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{item.title}</p>
                      {item.publishAt && (
                        <p className="text-xs text-slate-400">Published {formatDate(item.publishAt)}</p>
                      )}
                    </div>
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
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-6 text-sm text-slate-500">No current notices.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  suffix = "",
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  suffix?: string;
  icon: any;
  tone: string;
}) {
  return (
    <Card>
      <CardContent className="flex items-center justify-between p-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-950">
            <SpringNumber value={value} formatter={(v) => `${Math.round(v)}${suffix}`} />
          </p>
        </div>
        <div className={cn("flex h-10 w-10 items-center justify-center rounded-xl", tone)}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      </CardContent>
    </Card>
  );
}
