import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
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
import { SpotlightCard } from "../components/motion/SpotlightCard";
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
  paid: { label: "Paid", bar: "bg-emerald-500", badge: "bg-emerald-500/10 text-emerald-700 border-emerald-400/35" },
  partial: { label: "Partial", bar: "bg-amber-500", badge: "bg-amber-500/10 text-amber-800 border-amber-400/35" },
  pending: { label: "Pending", bar: "bg-cyan-500", badge: "bg-cyan-500/10 text-cyan-800 border-cyan-400/35" },
  overdue: { label: "Overdue", bar: "bg-rose-500", badge: "bg-rose-500/10 text-rose-700 border-rose-400/35" },
  waived: { label: "Waived", bar: "bg-slate-400", badge: "bg-slate-500/10 text-slate-600 border-slate-300/40" },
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
      className="group block h-full w-full rounded-2xl text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
    >
      <SpotlightCard className="h-full p-5 transition-transform duration-200 group-hover:-translate-y-1">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">{title}</p>
            {isLoading ? (
              <div className="mt-2 h-8 w-20 animate-pulse rounded-lg bg-slate-200" />
            ) : value === null ? (
              <span className="font-display mt-1.5 block text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
                —
              </span>
            ) : (
              <span className="font-display mt-1.5 block text-2xl font-bold tracking-tight text-slate-950 tabular-nums sm:text-3xl">
                <SpringNumber value={value} formatter={formatter} />
              </span>
            )}
            <p className="mt-1 text-[11px] font-medium text-slate-500">{subtitle}</p>
          </div>
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ring-black/5 ${tone}`}>
            {icon}
          </div>
        </div>
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-primary-700 opacity-60 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100">
          <span>Inspect</span>
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </div>
      </SpotlightCard>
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
    "Live campus telemetry, daily attendance pulse, and real-time revenue velocity in one spatial deck.",
    "Every class, learner, and rupee synchronized across your school command center.",
    "Monitor campus operations, financial health, and admissions with futuristic precision.",
    "Your institution’s operating system—clear, fast, and built for scale.",
  ];
  const welcomeMessage = welcomeMessages[new Date().getDay() % welcomeMessages.length];

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <div className="mx-auto max-w-7xl space-y-7">
        {/* Futuristic Holographic Executive Masthead */}
        <div>
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="section-masthead relative mb-6 overflow-hidden p-6 sm:p-7"
          >
            {/* Orbital decorative rings inside masthead */}
            <div
              aria-hidden="true"
              className="animate-orbit-slow pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full border border-cyan-400/20"
            >
              <span className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-300 shadow-[0_0_12px_#22d3ee]" />
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 right-24 h-56 w-56 rounded-full bg-indigo-500/20 blur-[70px]"
            />

            <div className="relative z-10 flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
              <div className="max-w-2xl">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-200">
                    <span className="telemetry-dot" />
                    Campus Live
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/15 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-cyan-200">
                    Ratio {studentTeacherRatio}
                  </span>
                </div>

                <div className="mt-3 flex items-center gap-2.5">
                  <Sparkles className="h-6 w-6 shrink-0 text-cyan-300" aria-hidden="true" />
                  <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
                    School{" "}
                    <span className="bg-gradient-to-r from-cyan-300 via-teal-200 to-indigo-300 bg-clip-text text-transparent">
                      Dashboard
                    </span>
                  </h1>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{welcomeMessage}</p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2.5 rounded-2xl border border-white/15 bg-white/[0.06] px-4 py-2.5 backdrop-blur-md">
                  <Calendar className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                  <div className="text-left">
                    <p className="font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-cyan-200/75">
                      Session Date
                    </p>
                    <p className="font-mono text-xs font-bold text-white">
                      {new Date().toLocaleDateString("en-IN", {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={refreshAll}
                  disabled={isFetching || chartsQuery.isFetching}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 text-xs font-bold text-white backdrop-blur-md transition hover:border-cyan-300/50 hover:bg-white/15 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isFetching || chartsQuery.isFetching ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  Refresh
                </button>

                <PremiumButton variant="gradient" size="sm" onClick={() => navigate("/analytics")}>
                  Executive Analytics
                  <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
                </PremiumButton>
              </div>
            </div>
          </motion.section>

          {hasError && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/35 bg-rose-500/10 p-4 backdrop-blur-md">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-500/20 text-rose-600">
                  <AlertCircle className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-rose-800">Failed to load dashboard data</p>
                  <p className="text-xs text-rose-700">School figures are currently unavailable.</p>
                </div>
              </div>
              <PremiumButton variant="outline" size="sm" onClick={() => refetch()}>
                Retry
              </PremiumButton>
            </div>
          )}

          {/* 6 Pointer-Tracking Spotlight KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <StatCard
              title="Students"
              value={stats ? stats.totalStudents : null}
              icon={<Users className="h-5 w-5" />}
              tone="bg-sky-500/12 text-sky-600"
              subtitle="Enrolled learners"
              isLoading={isLoading}
              onClick={() => navigate("/students")}
            />
            <StatCard
              title="Teachers"
              value={stats ? stats.totalTeachers : null}
              icon={<UserCheck className="h-5 w-5" />}
              tone="bg-emerald-500/12 text-emerald-600"
              subtitle="Active faculty"
              isLoading={isLoading}
              onClick={() => navigate("/teachers")}
            />
            <StatCard
              title="Classes"
              value={stats ? stats.totalClasses : null}
              icon={<Building2 className="h-5 w-5" />}
              tone="bg-indigo-500/12 text-indigo-600"
              subtitle="Learning spaces"
              isLoading={isLoading}
              onClick={() => navigate("/classes")}
            />
            <StatCard
              title="Collection"
              value={stats ? stats.todayCollection : null}
              formatter={(v) => formatCurrency(Math.round(v))}
              icon={<DollarSign className="h-5 w-5" />}
              tone="bg-amber-500/12 text-amber-600"
              subtitle="Today's revenue"
              isLoading={isLoading}
              onClick={() => navigate("/fees")}
            />
            <StatCard
              title="Attendance"
              value={stats ? stats.attendanceRate : null}
              formatter={(v) => `${v.toFixed(1)}%`}
              icon={<Calendar className="h-5 w-5" />}
              tone="bg-cyan-500/12 text-cyan-600"
              subtitle="Today's rate"
              isLoading={isLoading}
              onClick={() => navigate("/attendance")}
            />
            <StatCard
              title="Pending Fees"
              value={stats ? stats.pendingFees : null}
              icon={<TrendingUp className="h-5 w-5" />}
              tone="bg-rose-500/12 text-rose-600"
              subtitle="Requires attention"
              isLoading={isLoading}
              onClick={() => navigate("/fee-operations")}
            />
          </div>
        </div>

        {/* Analytics Visual Row */}
        <div className="grid gap-6 lg:grid-cols-2">
          <PremiumCard hover className="h-full">
            <PremiumCardHeader className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-slate-950">7-Day Attendance Pulse</h2>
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
                <div className="h-52 animate-pulse rounded-xl bg-slate-200/70" />
              ) : attendanceChartData.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">No attendance recorded in the last 7 days.</p>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={attendanceChartData} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="dashAttBarGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.95} />
                          <stop offset="100%" stopColor="#0d9488" stopOpacity={0.75} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                      <Tooltip
                        formatter={(value, _name, item: any) => [
                          `${value}% (${item?.payload?.present ?? 0}/${item?.payload?.total ?? 0})`,
                          "Presence",
                        ]}
                      />
                      <Bar dataKey="rate" fill="url(#dashAttBarGrad)" radius={[8, 8, 2, 2]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </PremiumCardContent>
          </PremiumCard>

          <PremiumCard hover className="h-full">
            <PremiumCardHeader className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-slate-950">30-Day Revenue Velocity</h2>
                <p className="text-xs text-slate-500">
                  Avg {formatCurrency(chartSummary.avgDailyCollection)}/day · {chartSummary.activeCollectionDays} active
                  collection day{chartSummary.activeCollectionDays === 1 ? "" : "s"}
                </p>
              </div>
              <Badge variant="success" className="font-mono">
                {formatCurrency(chartSummary.totalMonthCollection)}
              </Badge>
            </PremiumCardHeader>
            <PremiumCardContent>
              {chartsQuery.isLoading ? (
                <div className="h-52 animate-pulse rounded-xl bg-slate-200/70" />
              ) : collectionChartData.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">No payments recorded over the last 30 days.</p>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={collectionChartData} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
                      <defs>
                        <linearGradient id="dashCollectionGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.38} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} minTickGap={22} />
                      <YAxis tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                      <Tooltip formatter={(value) => [formatCurrency(Number(value)), "Collected"]} />
                      <Area
                        type="monotone"
                        dataKey="total"
                        stroke="#10b981"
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

        {/* Fee Health Breakdown + Campus Command Launchpad */}
        <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <PremiumCard hover className="h-full">
            <PremiumCardHeader className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-primary-600" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-base font-bold text-slate-950">Fee Health Distribution</h2>
                  <p className="text-xs text-slate-500">Current academic year account breakdown</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate("/fee-operations")}
                className="font-mono text-[11px] font-bold text-primary-700 hover:underline"
              >
                Fee Operations →
              </button>
            </PremiumCardHeader>
            <PremiumCardContent className="space-y-4">
              {chartsQuery.isLoading ? (
                <div className="h-36 animate-pulse rounded-xl bg-slate-200/70" />
              ) : feeStatus.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">
                  No fee records generated for the current year yet.
                </p>
              ) : (
                <>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-200/60">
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
                            <p className="font-mono text-[11px] font-bold uppercase tracking-wider">{style.label}</p>
                            <p className="text-[11px] opacity-80 tabular-nums">
                              {item.count} record{item.count === 1 ? "" : "s"}
                            </p>
                          </div>
                          <p className="font-mono text-sm font-extrabold tabular-nums">{formatCurrency(item.total)}</p>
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
              <h2 className="font-display text-base font-bold text-slate-950">Campus Command Launchpad</h2>
              <p className="text-xs text-slate-500">Jump straight into daily administrative studios</p>
            </PremiumCardHeader>
            <PremiumCardContent className="grid gap-2.5 sm:grid-cols-2">
              {[
                { label: "Admit Student", sub: "New enrollment", to: "/students", state: { openAdmission: true }, icon: Users, tone: "bg-cyan-500/12 text-cyan-600" },
                { label: "Mark Attendance", sub: "Daily roll call", to: "/attendance", icon: ShieldCheck, tone: "bg-emerald-500/12 text-emerald-600" },
                { label: "Collect Fees", sub: "Receipts & UPI", to: "/fees", icon: DollarSign, tone: "bg-amber-500/12 text-amber-600" },
                { label: "Exams & Marks", sub: "Gradebook studio", to: "/exams", icon: ClipboardList, tone: "bg-sky-500/12 text-sky-600" },
                { label: "Broadcast Notice", sub: "School alerts", to: "/notices", icon: Megaphone, tone: "bg-indigo-500/12 text-indigo-600" },
                { label: "At-Risk Watch", sub: "Early warning", to: "/students/at-risk", icon: ShieldAlert, tone: "bg-rose-500/12 text-rose-600" },
                { label: "PTM Scheduler", sub: "Parent meetings", to: "/ptm", icon: HeartHandshake, tone: "bg-teal-500/12 text-teal-600" },
                { label: "Reports Center", sub: "Excel & CSV", to: "/reports", icon: BarChart3, tone: "bg-slate-500/12 text-slate-600" },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => navigate(item.to, item.state ? { state: item.state } : undefined)}
                  className="group flex items-center gap-3 rounded-xl border border-slate-200/75 bg-white/80 p-3 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-primary-400/60 hover:bg-white hover:shadow-md"
                >
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105 ${item.tone}`}>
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
          <PremiumCard className="border-amber-400/40 bg-gradient-to-r from-amber-500/10 via-transparent to-transparent">
            <PremiumCardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600">
                  <Cake className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-950">Today&apos;s Student Birthdays</p>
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
                    className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-white/85 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm transition hover:border-amber-400 hover:bg-amber-50"
                  >
                    <span>
                      {student.firstName} {student.lastName}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">{student.admissionNo}</span>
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
              <h3 className="font-display text-lg font-bold text-slate-950">Recent Admissions</h3>
              <Badge variant="info">{recentAdmissions.length}</Badge>
            </div>
            <button
              type="button"
              onClick={() => navigate("/students")}
              className="font-mono text-[11px] font-bold text-primary-700 transition hover:underline"
            >
              View all students →
            </button>
          </PremiumCardHeader>
          <PremiumCardContent className="pt-4">
            {isLoading ? (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-200/70" />
                ))}
              </div>
            ) : recentAdmissions.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-slate-300/70 px-6 py-12 text-center">
                <Users className="mx-auto mb-3 h-8 w-8 text-slate-400" aria-hidden="true" />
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
                    className="group flex items-center gap-3 rounded-xl border border-slate-200/75 bg-white/80 p-3 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-primary-400/60 hover:bg-white hover:shadow-md"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary-500/20 to-cyan-500/20 text-sm font-bold text-primary-700">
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
                    <Badge variant="secondary" className="font-mono">
                      {student.admissionNo}
                    </Badge>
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
