import { useNavigate } from "react-router-dom";
import { formatCurrency } from "../utils/index.js";
import { useQuery } from "@tanstack/react-query";
import api from "../lib/api";
import { PremiumCard, PremiumCardHeader, PremiumCardContent } from "../components/ui/PremiumCard.js";
import { PremiumButton } from "../components/ui/PremiumButton.js";
import { Badge } from "../components/ui/Badge.js";
import { GlassPanel } from "../components/ui/GlassPanel.js";
import {
  Users,
  UserCheck,
  Building2,
  DollarSign,
  Calendar,
  TrendingUp,
  ArrowUpRight,
  Sparkles,
  ShieldCheck,
  AlertCircle,
  Cake,
  BarChart3,
} from "lucide-react";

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

function StatCard({
  title,
  value,
  icon,
  tone,
  subtitle,
  isLoading,
  onClick,
}: {
  title: string;
  value: number | string;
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
      <PremiumCard hover className="relative h-full overflow-hidden transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-primary-300">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary-50/40 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
        <PremiumCardContent className="pb-6 pt-5">
          <div className="mb-3 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{title}</p>
              {isLoading ? (
                <div className="mt-2 h-8 w-20 animate-pulse rounded-lg bg-slate-200" />
              ) : (
                <span className="mt-1.5 block text-2xl font-black tracking-tight text-slate-900 tabular-nums sm:text-3xl">
                  {value}
                </span>
              )}
              <p className="mt-1 text-[11px] font-medium text-slate-400">{subtitle}</p>
            </div>
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}>
              {icon}
            </div>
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

const FEE_STATUS_STYLE: Record<string, { label: string; bar: string; badge: string }> = {
  paid: { label: "Paid", bar: "bg-emerald-500", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  partial: { label: "Partial", bar: "bg-amber-500", badge: "bg-amber-50 text-amber-800 border-amber-200" },
  pending: { label: "Pending", bar: "bg-sky-500", badge: "bg-sky-50 text-sky-800 border-sky-200" },
  overdue: { label: "Overdue", bar: "bg-rose-500", badge: "bg-rose-50 text-rose-800 border-rose-200" },
  waived: { label: "Waived", bar: "bg-slate-400", badge: "bg-slate-100 text-slate-700 border-slate-200" },
};

export default function DashboardPage() {
  const navigate = useNavigate();
  const { data, isLoading, isError: hasError, refetch } = useQuery({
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
  const attendanceTrend = chartsQuery.data?.attendanceTrend ?? [];
  const collectionTrend = chartsQuery.data?.collectionTrend ?? [];
  const feeStatus = chartsQuery.data?.feeStatus ?? [];
  const birthdays = birthdaysQuery.data?.birthdays ?? [];

  const totalMonthCollection = collectionTrend.reduce((sum, day) => sum + Number(day.total || 0), 0);
  const totalFeeRows = feeStatus.reduce((sum, item) => sum + Number(item.count || 0), 0);

  const welcomeMessages = [
    "Good morning! Ready for a productive day?",
    "Welcome back, Principal. Here's your school overview.",
    "Great things are happening at your school today.",
    "Your school operations, clearly organized.",
  ];
  const welcomeMessage = welcomeMessages[new Date().getDay() % welcomeMessages.length];

  return (
    <div className="min-h-screen bg-slate-50 relative overflow-x-hidden">
      <div className="mx-auto max-w-7xl space-y-8">
        <div>
          <GlassPanel className="section-masthead mb-6">
            <div className="flex flex-col justify-between gap-4 p-6 md:flex-row md:items-center">
              <div>
                <div className="mb-2 flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-primary-600" aria-hidden="true" />
                  <h1 className="text-2xl font-black tracking-tight text-slate-900">School Dashboard</h1>
                </div>
                <p className="text-sm leading-relaxed text-slate-600">{welcomeMessage}</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/80 text-primary-700 shadow-sm">
                  <Calendar className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="hidden text-right sm:block">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Today</p>
                  <p className="text-sm font-semibold text-slate-900">
                    {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                  </p>
                </div>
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

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <StatCard
              title="Students"
              value={stats?.totalStudents ?? "—"}
              icon={<Users className="h-5 w-5" />}
              tone="bg-blue-50 text-blue-600"
              subtitle="Enrolled learners"
              isLoading={isLoading}
              onClick={() => navigate("/students")}
            />
            <StatCard
              title="Teachers"
              value={stats?.totalTeachers ?? "—"}
              icon={<UserCheck className="h-5 w-5" />}
              tone="bg-emerald-50 text-emerald-600"
              subtitle="Active faculty"
              isLoading={isLoading}
              onClick={() => navigate("/teachers")}
            />
            <StatCard
              title="Classes"
              value={stats?.totalClasses ?? "—"}
              icon={<Building2 className="h-5 w-5" />}
              tone="bg-violet-50 text-violet-600"
              subtitle="Learning spaces"
              isLoading={isLoading}
              onClick={() => navigate("/classes")}
            />
            <StatCard
              title="Collection"
              value={stats ? formatCurrency(stats.todayCollection) : "—"}
              icon={<DollarSign className="h-5 w-5" />}
              tone="bg-amber-50 text-amber-600"
              subtitle="Today's revenue"
              isLoading={isLoading}
              onClick={() => navigate("/fees")}
            />
            <StatCard
              title="Attendance"
              value={stats ? `${stats.attendanceRate}%` : "—"}
              icon={<Calendar className="h-5 w-5" />}
              tone="bg-orange-50 text-orange-600"
              subtitle="Today's rate"
              isLoading={isLoading}
              onClick={() => navigate("/attendance")}
            />
            <StatCard
              title="Pending Fees"
              value={stats?.pendingFees ?? "—"}
              icon={<TrendingUp className="h-5 w-5" />}
              tone="bg-rose-50 text-rose-600"
              subtitle="Requires attention"
              isLoading={isLoading}
              onClick={() => navigate("/fee-operations")}
            />
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <PremiumCard hover className="h-full">
            <PremiumCardHeader className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">7-Day Attendance Pulse</h2>
                <p className="text-xs text-slate-500">Daily recorded student presence rate</p>
              </div>
              <BarChart3 className="h-4 w-4 text-primary-600" aria-hidden="true" />
            </PremiumCardHeader>
            <PremiumCardContent>
              {chartsQuery.isLoading ? (
                <div className="h-36 animate-pulse rounded-xl bg-slate-100" />
              ) : attendanceTrend.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">No attendance recorded in the last 7 days.</p>
              ) : (
                <div className="grid grid-cols-7 items-end gap-2 pt-4" style={{ minHeight: "10rem" }}>
                  {attendanceTrend.map((day) => {
                    const heightPct = Math.max(8, Math.min(100, day.rate || 0));
                    const shortDay = new Date(`${day.date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" });
                    return (
                      <div key={day.date} className="flex flex-col items-center gap-2">
                        <span className="text-[11px] font-bold text-slate-700 tabular-nums">{day.total > 0 ? `${day.rate}%` : "—"}</span>
                        <div className="flex h-24 w-full items-end rounded-lg bg-slate-100 p-1">
                          <div
                            className="w-full rounded-md bg-gradient-to-t from-primary-700 to-primary-400 transition-all duration-300"
                            style={{ height: `${day.total > 0 ? heightPct : 6}%`, opacity: day.total > 0 ? 1 : 0.35 }}
                            title={`${day.date}: ${day.present}/${day.total} (${day.rate}%)`}
                          />
                        </div>
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{shortDay}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </PremiumCardContent>
          </PremiumCard>

          <PremiumCard hover className="h-full">
            <PremiumCardHeader className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Fee Health &amp; 30-Day Collection</h2>
                <p className="text-xs text-slate-500">Current academic year distribution</p>
              </div>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 tabular-nums">
                {formatCurrency(totalMonthCollection)} / 30d
              </span>
            </PremiumCardHeader>
            <PremiumCardContent className="space-y-4">
              {chartsQuery.isLoading ? (
                <div className="h-36 animate-pulse rounded-xl bg-slate-100" />
              ) : feeStatus.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">No fee records generated for the current year yet.</p>
              ) : (
                <>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    {feeStatus.map((item) => {
                      const pct = totalFeeRows > 0 ? (item.count / totalFeeRows) * 100 : 0;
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
                        <div key={item._id} className={`flex items-center justify-between rounded-xl border px-3 py-2.5 ${style.badge}`}>
                          <div>
                            <p className="text-xs font-bold uppercase tracking-wide">{style.label}</p>
                            <p className="text-[11px] opacity-80 tabular-nums">{item.count} record{item.count === 1 ? "" : "s"}</p>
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
        </div>

        {birthdays.length > 0 && (
          <PremiumCard className="border-amber-200/80 bg-gradient-to-r from-amber-50/70 via-white to-white">
            <PremiumCardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <Cake className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">Today&apos;s Student Birthdays</p>
                  <p className="text-xs text-slate-500">{birthdays.length} learner{birthdays.length === 1 ? "" : "s"} celebrating today</p>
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
                    <span>{student.firstName} {student.lastName}</span>
                    <span className="text-slate-400">{student.admissionNo}</span>
                  </button>
                ))}
              </div>
            </PremiumCardContent>
          </PremiumCard>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          <PremiumCard hover glass className="h-full">
            <PremiumCardHeader>
              <h3 className="text-lg font-bold text-slate-900">Admit New Student</h3>
              <p className="mt-1 text-sm text-slate-500">Welcome a new learner to your school</p>
            </PremiumCardHeader>
            <PremiumCardContent className="pt-4">
              <div className="mb-4 flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
                <Users className="h-7 w-7" aria-hidden="true" />
              </div>
              <p className="mb-6 text-sm leading-relaxed text-slate-600">
                Collect admission details, assign class &amp; section, and generate student ID instantly.
              </p>
              <PremiumButton variant="gradient" size="sm" className="w-full" onClick={() => navigate("/students", { state: { openAdmission: true } })}>
                Add Student <ArrowUpRight className="ml-2 h-3 w-3" />
              </PremiumButton>
            </PremiumCardContent>
          </PremiumCard>

          <PremiumCard hover glass className="h-full">
            <PremiumCardHeader>
              <h3 className="text-lg font-bold text-slate-900">Mark Attendance</h3>
              <p className="mt-1 text-sm text-slate-500">Quick daily attendance entry</p>
            </PremiumCardHeader>
            <PremiumCardContent className="pt-4">
              <div className="mb-4 flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <ShieldCheck className="h-7 w-7" aria-hidden="true" />
              </div>
              <p className="mb-6 text-sm leading-relaxed text-slate-600">
                Select class &amp; section, mark present/absent for each student, and save in one click.
              </p>
              <PremiumButton variant="gradient" size="sm" className="w-full" onClick={() => navigate("/attendance")}>
                Mark Attendance <ArrowUpRight className="ml-2 h-3 w-3" />
              </PremiumButton>
            </PremiumCardContent>
          </PremiumCard>

          <PremiumCard hover className="h-full">
            <PremiumCardHeader>
              <h3 className="text-lg font-bold text-slate-900">Manage Fees</h3>
              <p className="mt-1 text-sm text-slate-500">Track collections &amp; dues</p>
            </PremiumCardHeader>
            <PremiumCardContent className="pt-4">
              <div className="mb-4 flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <DollarSign className="h-7 w-7" aria-hidden="true" />
              </div>
              <p className="mb-6 text-sm leading-relaxed text-slate-600">
                View outstanding fees, record payments, and generate receipts for parents.
              </p>
              <PremiumButton variant="gradient" size="sm" className="w-full" onClick={() => navigate("/fees")}>
                Manage Fees <ArrowUpRight className="ml-2 h-3 w-3" />
              </PremiumButton>
            </PremiumCardContent>
          </PremiumCard>
        </div>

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
                      {student.firstName?.charAt(0)}{student.lastName?.charAt(0)}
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
