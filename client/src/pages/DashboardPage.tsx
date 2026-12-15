import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  Building2,
  Cake,
  Calendar,
  ClipboardList,
  DollarSign,
  HeartHandshake,
  Megaphone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import api from "../lib/api";
import { formatCurrency } from "../utils/index.js";
import { PremiumCard, PremiumCardContent, PremiumCardHeader } from "../components/ui/PremiumCard.js";
import { PremiumButton } from "../components/ui/PremiumButton.js";
import { Badge } from "../components/ui/Badge.js";
import { GlassPanel } from "../components/ui/GlassPanel.js";
import { SpringNumber } from "../components/motion/SpringNumber";
import {
  computeStudentTeacherRatio,
  summarizeDashboardCharts,
} from "../components/admin/adminCoreHelpers";

interface DashboardStatsResponse {
  stats: {
    totalStudents: number;
    totalTeachers: number;
    totalClasses: number;
    todayCollection: number;
    attendanceRate: number;
    pendingFees: number;
  };
  recentAdmissions: {
    _id: string;
    firstName: string;
    lastName: string;
    admissionNo: string;
    classId?: { displayName?: string; name?: string };
  }[];
}

interface DashboardChartsResponse {
  attendanceTrend: Array<{ date: string; present: number; total: number; rate: number }>;
  collectionTrend: Array<{ date: string; total: number }>;
  feeStatus: Array<{ _id: string; count: number; total: number }>;
}

interface DashboardBirthdaysResponse {
  birthdays: Array<{
    _id: string;
    admissionNo: string;
    firstName: string;
    lastName: string;
  }>;
}

const FEE_STATUS_STYLE: Record<string, { label: string; bar: string; badge: string }> = {
  paid: { label: "Paid", bar: "bg-emerald-500", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  partial: { label: "Partial", bar: "bg-amber-500", badge: "bg-amber-50 text-amber-800 border-amber-200" },
  pending: { label: "Pending", bar: "bg-sky-500", badge: "bg-sky-50 text-sky-800 border-sky-200" },
  overdue: { label: "Overdue", bar: "bg-rose-500", badge: "bg-rose-50 text-rose-800 border-rose-200" },
  waived: { label: "Waived", bar: "bg-slate-400", badge: "bg-slate-100 text-slate-700 border-slate-200" },
};

function StatCard({
  title,
  value,
  formatter,
  icon,
  tone,
  subtitle,
  isLoading,
  onClick,
}: {
  title: string;
  value: number | null;
  formatter?: (val: number) => string;
  icon: React.ReactNode;
  tone: string;
  subtitle: string;
  isLoading: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group block h-full w-full rounded-2xl text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
    >
      <PremiumCard
        hover
        className="relative h-full overflow-hidden transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-primary-300"
      >
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary-50/40 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
        <PremiumCardContent className="pb-5 pt-5">
          <div className="mb-2.5 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{title}</p>
              {isLoading ? (
                <div className="mt-2 h-8 w-20 animate-pulse rounded-lg bg-slate-200" />
              ) : value === null ? (
                <span className="mt-1.5 block text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">—</span>
              ) : (
                <span className="mt-1.5 block text-2xl font-black tracking-tight text-slate-900 tabular-nums sm:text-3xl">
                  <SpringNumber value={value} formatter={formatter} />
                </span>
              )}
              <p className="mt-1 text-[11px] font-medium text-slate-400">{subtitle}</p>
            </div>
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}>{icon}</div>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-primary-700 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
            <span>Open</span>
            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
          </div>
        </PremiumCardContent>
      </PremiumCard>
    </button>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();

  const { data, isLoading, isFetching, isError: hasError, refetch } = useQuery({
    queryKey: ["dashboard", "stats"],
    queryFn: async () => (await api.get<DashboardStatsResponse>("/dashboard/stats")).data,
  });

  const chartsQuery = useQuery({
    queryKey: ["dashboard", "charts"],
    queryFn: async () => (await api.get<DashboardChartsResponse>("/dashboard/charts")).data,
  });

  const birthdaysQuery = useQuery({
    queryKey: ["dashboard", "birthdays"],
    queryFn: async () => (await api.get<DashboardBirthdaysResponse>("/dashboard/birthdays")).data,
  });

  const stats = data?.stats;
  const recentAdmissions = data?.recentAdmissions ?? [];
  const attendanceTrend = useMemo(() => chartsQuery.data?.attendanceTrend ?? [], [chartsQuery.data?.attendanceTrend]);
  const collectionTrend = useMemo(() => chartsQuery.data?.collectionTrend ?? [], [chartsQuery.data?.collectionTrend]);
  const feeStatus = useMemo(() => chartsQuery.data?.feeStatus ?? [], [chartsQuery.data?.feeStatus]);
  const birthdays = birthdaysQuery.data?.birthdays ?? [];

  const chartSummary = useMemo(
    () => summarizeDashboardCharts(attendanceTrend, collectionTrend, feeStatus),
    [attendanceTrend, collectionTrend, feeStatus],
  );

  const attendanceChartData = useMemo(
    () =>
      attendanceTrend.map((day) => ({
        ...day,
        label: new Date(`${day.date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" }),
      })),
    [attendanceTrend],
  );

  const collectionChartData = useMemo(
    () =>
      collectionTrend.map((day) => ({
        ...day,
        label: day.date.slice(5),
      })),
    [collectionTrend],
  );

  const studentTeacherRatio = useMemo(
    () => computeStudentTeacherRatio(stats?.totalStudents, stats?.totalTeachers),
    [stats?.totalStudents, stats?.totalTeachers],
  );

  const refreshAll = () => {
    void Promise.all([refetch(), chartsQuery.refetch(), birthdaysQuery.refetch()]);
  };

  const welcomeMessages = [
    "Good day! Ready for a smooth school operations cycle?",
    "Welcome back. Here is your live campus health and financial pulse.",
    "Track attendance, collections, and admissions from one executive cockpit.",
    "Your school operations, clearly organized and actionable.",
  ];
  const welcomeMessage = welcomeMessages[new Date().getDay() % welcomeMessages.length];

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-slate-50">
      <div className="mx-auto max-w-7xl space-y-7">
        {/* Executive Masthead */}
        <div>
          <GlassPanel className="section-masthead mb-6">
            <div className="flex flex-col justify-between gap-4 p-6 md:flex-row md:items-center">
              <div>
                <div className="mb-1.5 flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-primary-600" aria-hidden="true" />
                  <h1 className="text-2xl font-black tracking-tight text-slate-900">School Dashboard</h1>
                  <Badge variant="info">Ratio {studentTeacherRatio}</Badge>
                </div>
                <p className="text-sm leading-relaxed text-slate-600">{welcomeMessage}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white/80 px-3.5 py-2 shadow-sm">
                  <Calendar className="h-4 w-4 text-primary-700" aria-hidden="true" />
                  <div className="text-left">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Today</p>
                    <p className="text-xs font-bold text-slate-900">
                      {new Date().toLocaleDateString("en-IN", {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                  </div>
                </div>
                <PremiumButton
                  variant="outline"
                  size="sm"
                  onClick={refreshAll}
                  disabled={isFetching || chartsQuery.isFetching}
                >
                  <RefreshCw
                    className={`mr-1.5 h-3.5 w-3.5 ${isFetching || chartsQuery.isFetching ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  Refresh
                </PremiumButton>
                <PremiumButton variant="gradient" size="sm" onClick={() => navigate("/analytics")}>
                  Executive Analytics
                  <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
                </PremiumButton>
              </div>
            </div>
          </GlassPanel>

          {hasError && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                  <AlertCircle className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-rose-800">Failed to load dashboard data</p>
                  <p className="text-xs text-rose-600">School figures are currently unavailable.</p>
                </div>
              </div>
              <PremiumButton variant="outline" size="sm" onClick={() => refetch()}>
                Retry
              </PremiumButton>
            </div>
          )}

          {/* 6 KPI Strip */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <StatCard
              title="Students"
              value={stats ? stats.totalStudents : null}
              icon={<Users className="h-5 w-5" />}
              tone="bg-blue-50 text-blue-600"
              subtitle="Enrolled learners"
              isLoading={isLoading}
              onClick={() => navigate("/students")}
            />
            <StatCard
              title="Teachers"
              value={stats ? stats.totalTeachers : null}
              icon={<UserCheck className="h-5 w-5" />}
              tone="bg-emerald-50 text-emerald-600"
              subtitle="Active faculty"
              isLoading={isLoading}
              onClick={() => navigate("/teachers")}
            />
            <StatCard
              title="Classes"
              value={stats ? stats.totalClasses : null}
              icon={<Building2 className="h-5 w-5" />}
              tone="bg-violet-50 text-violet-600"
              subtitle="Learning spaces"
              isLoading={isLoading}
              onClick={() => navigate("/classes")}
            />
            <StatCard
              title="Collection"
              value={stats ? stats.todayCollection : null}
              formatter={(v) => formatCurrency(Math.round(v))}
              icon={<DollarSign className="h-5 w-5" />}
              tone="bg-amber-50 text-amber-600"
              subtitle="Today's revenue"
              isLoading={isLoading}
              onClick={() => navigate("/fees")}
            />
            <StatCard
              title="Attendance"
              value={stats ? stats.attendanceRate : null}
              formatter={(v) => `${v.toFixed(1)}%`}
              icon={<Calendar className="h-5 w-5" />}
              tone="bg-orange-50 text-orange-600"
              subtitle="Today's rate"
              isLoading={isLoading}
              onClick={() => navigate("/attendance")}
            />
            <StatCard
              title="Pending Fees"
              value={stats ? stats.pendingFees : null}
              icon={<TrendingUp className="h-5 w-5" />}
              tone="bg-rose-50 text-rose-600"
              subtitle="Requires attention"
              isLoading={isLoading}
              onClick={() => navigate("/fee-operations")}
            />
          </div>
        </div>

        {/* Analytics Visual Row: 7-Day Attendance + 30-Day Revenue Trend */}
        <div className="grid gap-6 lg:grid-cols-2">
          <PremiumCard hover className="h-full">
            <PremiumCardHeader className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">7-Day Attendance Pulse</h2>
                <p className="text-xs text-slate-500">
                  Daily recorded presence · {chartSummary.recordedDaysCount}/7 days logged
                </p>
              </div>
              <Badge variant={chartSummary.avgAttendanceRate >= 85 ? "success" : "info"}>
                Avg {chartSummary.avgAttendanceRate}%
              </Badge>
            </PremiumCardHeader>
            <PremiumCardContent>
              {chartsQuery.isLoading ? (
                <div className="h-52 animate-pulse rounded-xl bg-slate-100" />
              ) : attendanceChartData.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">No attendance recorded in the last 7 days.</p>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={attendanceChartData} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
                      <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                      <Tooltip
                        formatter={(value, _name, item: any) => [
                          `${value}% (${item?.payload?.present ?? 0}/${item?.payload?.total ?? 0})`,
                          "Presence",
                        ]}
                      />
                      <Bar dataKey="rate" fill="var(--chart-primary)" radius={[6, 6, 0, 0]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </PremiumCardContent>
          </PremiumCard>

          <PremiumCard hover className="h-full">
            <PremiumCardHeader className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">30-Day Revenue Velocity</h2>
                <p className="text-xs text-slate-500">
                  Avg {formatCurrency(chartSummary.avgDailyCollection)}/day · {chartSummary.activeCollectionDays} active
                  collection day{chartSummary.activeCollectionDays === 1 ? "" : "s"}
                </p>
              </div>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 tabular-nums">
                {formatCurrency(chartSummary.totalMonthCollection)}
              </span>
            </PremiumCardHeader>
            <PremiumCardContent>
              {chartsQuery.isLoading ? (
                <div className="h-52 animate-pulse rounded-xl bg-slate-100" />
              ) : collectionChartData.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">No payments recorded over the last 30 days.</p>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={collectionChartData} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
                      <defs>
                        <linearGradient id="dashCollectionGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="var(--chart-success)" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="var(--chart-success)" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} minTickGap={22} />
                      <YAxis tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                      <Tooltip formatter={(value) => [formatCurrency(Number(value)), "Collected"]} />
                      <Area
                        type="monotone"
                        dataKey="total"
                        stroke="var(--chart-success)"
                        strokeWidth={2.5}
                        fill="url(#dashCollectionGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </PremiumCardContent>
          </PremiumCard>
        </div>

        {/* Fee Health Breakdown + Quick Campus Shortcuts */}
        <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <PremiumCard hover className="h-full">
            <PremiumCardHeader className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-primary-600" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-bold text-slate-900">Fee Health Distribution</h2>
                  <p className="text-xs text-slate-500">Current academic year account breakdown</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate("/fee-operations")}
                className="text-xs font-bold text-primary-700 hover:underline"
              >
                Fee Operations →
              </button>
            </PremiumCardHeader>
            <PremiumCardContent className="space-y-4">
              {chartsQuery.isLoading ? (
                <div className="h-36 animate-pulse rounded-xl bg-slate-100" />
              ) : feeStatus.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">
                  No fee records generated for the current year yet.
                </p>
              ) : (
                <>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    {feeStatus.map((item) => {
                      const pct = chartSummary.totalFeeRows > 0 ? (item.count / chartSummary.totalFeeRows) * 100 : 0;
                      const style = FEE_STATUS_STYLE[item._id] ?? FEE_STATUS_STYLE.pending;
                      return (
                        <div
                          key={item._id}
                          className={`${style.bar} transition-all duration-300`}
                          style={{ width: `${pct}%` }}
                          title={`${style.label}: ${item.count} (${formatCurrency(item.total)})`}
                        />
                      );
                    })}
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {feeStatus.map((item) => {
                      const style = FEE_STATUS_STYLE[item._id] ?? FEE_STATUS_STYLE.pending;
                      return (
                        <div
                          key={item._id}
                          className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${style.badge}`}
                        >
                          <div>
                            <p className="text-xs font-bold uppercase tracking-wide">{style.label}</p>
                            <p className="text-[11px] opacity-80 tabular-nums">
                              {item.count} record{item.count === 1 ? "" : "s"}
                            </p>
                          </div>
                          <p className="text-sm font-extrabold tabular-nums">{formatCurrency(item.total)}</p>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </PremiumCardContent>
          </PremiumCard>

          <PremiumCard hover className="h-full">
            <PremiumCardHeader>
              <h2 className="text-base font-bold text-slate-900">Campus Command Shortcuts</h2>
              <p className="text-xs text-slate-500">Jump straight into daily administrative desks</p>
            </PremiumCardHeader>
            <PremiumCardContent className="grid gap-2.5 sm:grid-cols-2">
              {[
                { label: "Admit Student", sub: "New enrollment", to: "/students", state: { openAdmission: true }, icon: Users, tone: "bg-primary-50 text-primary-700" },
                { label: "Mark Attendance", sub: "Daily roll call", to: "/attendance", icon: ShieldCheck, tone: "bg-emerald-50 text-emerald-700" },
                { label: "Collect Fees", sub: "Receipts & UPI", to: "/fees", icon: DollarSign, tone: "bg-amber-50 text-amber-700" },
                { label: "Exams & Marks", sub: "Gradebook studio", to: "/exams", icon: ClipboardList, tone: "bg-sky-50 text-sky-700" },
                { label: "Broadcast Notice", sub: "School alerts", to: "/notices", icon: Megaphone, tone: "bg-violet-50 text-violet-700" },
                { label: "At-Risk Watch", sub: "Early warning", to: "/students/at-risk", icon: ShieldAlert, tone: "bg-rose-50 text-rose-700" },
                { label: "PTM Scheduler", sub: "Parent meetings", to: "/ptm", icon: HeartHandshake, tone: "bg-teal-50 text-teal-700" },
                { label: "Reports Center", sub: "Excel & CSV", to: "/reports", icon: BarChart3, tone: "bg-slate-100 text-slate-700" },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => navigate(item.to, item.state ? { state: item.state } : undefined)}
                  className="group flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white p-3 text-left transition hover:border-primary-300 hover:bg-primary-50/30"
                >
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.tone}`}>
                    <item.icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-900">{item.label}</p>
                    <p className="truncate text-[11px] text-slate-500">{item.sub}</p>
                  </div>
                </button>
              ))}
            </PremiumCardContent>
          </PremiumCard>
        </div>

        {/* Today's Student Birthdays */}
        {birthdays.length > 0 && (
          <PremiumCard className="border-amber-200/80 bg-gradient-to-r from-amber-50/70 via-white to-white">
            <PremiumCardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <Cake className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">Today&apos;s Student Birthdays</p>
                  <p className="text-xs text-slate-500">
                    {birthdays.length} learner{birthdays.length === 1 ? "" : "s"} celebrating today
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {birthdays.map((student) => (
                  <button
                    key={student._id}
                    type="button"
                    onClick={() => navigate(`/students/${student._id}`)}
                    className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm transition hover:border-amber-300 hover:bg-amber-50"
                  >
                    <span>
                      {student.firstName} {student.lastName}
                    </span>
                    <span className="text-slate-400">{student.admissionNo}</span>
                  </button>
                ))}
              </div>
            </PremiumCardContent>
          </PremiumCard>
        )}

        {/* Recent Admissions */}
        <PremiumCard hover className="h-full">
          <PremiumCardHeader className="flex flex-row items-center justify-between">
            <div className="flex items-center gap-3">
              <h3 className="text-lg font-bold text-slate-900">Recent Admissions</h3>
              <Badge variant="secondary">{recentAdmissions.length}</Badge>
            </div>
            <button
              type="button"
              onClick={() => navigate("/students")}
              className="text-xs font-semibold text-primary-700 transition hover:text-primary-900"
            >
              View all students →
            </button>
          </PremiumCardHeader>
          <PremiumCardContent className="pt-4">
            {isLoading ? (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-200" />
                ))}
              </div>
            ) : recentAdmissions.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 px-6 py-12 text-center">
                <Users className="mx-auto mb-3 h-8 w-8 text-slate-300" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-600">No admissions yet</p>
                <p className="mt-1 text-xs text-slate-400">Start by adding your first student</p>
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {recentAdmissions.map((student) => (
                  <button
                    key={student._id}
                    type="button"
                    onClick={() => navigate(`/students/${student._id}`)}
                    className="group flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white p-3 text-left transition-all hover:border-primary-300 hover:bg-primary-50/30"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-sm font-bold text-primary-700">
                      {student.firstName?.charAt(0)}
                      {student.lastName?.charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {student.firstName} {student.lastName}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {student.classId?.displayName || student.classId?.name || "Enrolled"}
                      </p>
                    </div>
                    <Badge variant="secondary">{student.admissionNo}</Badge>
                  </button>
                ))}
              </div>
            )}
          </PremiumCardContent>
        </PremiumCard>
      </div>
    </div>
  );
}
