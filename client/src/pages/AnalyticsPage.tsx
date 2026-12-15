import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BrainCircuit,
  Building2,
  CheckCircle2,
  DollarSign,
  Download,
  GraduationCap,
  RefreshCw,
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
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { SpringNumber } from "../components/motion/SpringNumber";
import {
  buildAnalyticsCsv,
  summarizeAnalyticsMetrics,
} from "../components/admin/adminCoreHelpers";
import api from "../lib/api";
import { useUIStore } from "../store/uiStore";
import { cn, formatCurrency, formatDateTime } from "../utils";

const ranges = [7, 30, 90] as const;
type Range = (typeof ranges)[number];

export default function AnalyticsPage() {
  const addToast = useUIStore((state) => state.addToast);
  const [range, setRange] = useState<Range>(30);

  const overview = useQuery({
    queryKey: ["analytics", "overview", range],
    queryFn: async () => (await api.get(`/analytics/overview?range=${range}`)).data,
  });

  const aiStatus = useQuery({
    queryKey: ["analytics", "ai", "status"],
    queryFn: async () => (await api.get("/analytics/ai/status")).data,
  });

  const insights = useQuery({
    queryKey: ["analytics", "ai", "insights", range],
    queryFn: async () => (await api.get(`/analytics/ai/insights?range=${range}`)).data,
    enabled: false,
  });

  const data = overview.data;
  const snapshot = data?.snapshot;
  const quality = data?.dataQuality;

  const derived = useMemo(() => summarizeAnalyticsMetrics(data), [data]);
  const qualityLabel = derived.qualityIssues === 0 ? "Checks clean" : `${derived.qualityIssues} items to review`;

  const trendSeries = useMemo(
    () => (data?.trends ?? []).map((item: any) => ({ ...item, label: item.date.slice(5) })),
    [data?.trends],
  );

  const feeStatus = useMemo(
    () =>
      (data?.feeStatus ?? []).map((item: any) => ({
        ...item,
        label: item.status.replace(/_/g, " "),
      })),
    [data?.feeStatus],
  );

  const exportTrendCsv = () => {
    if (!trendSeries.length) return;
    const csv = buildAnalyticsCsv(data.trends);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `school-analytics-${range}d.csv`;
    link.click();
    URL.revokeObjectURL(url);
    addToast(`Exported ${range}-day analytics series as CSV.`, "success");
  };

  return (
    <div className="space-y-6 lg:space-y-7">
      {/* Header */}
      <header className="rounded-3xl border border-slate-200/80 bg-white px-5 py-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:px-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-primary-600">
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Decision Support · {data?.academicYear?.name || "Current Academic Year"}</span>
            </div>
            <h1 className="mt-2 text-2xl font-extrabold tracking-[-0.035em] text-slate-950 sm:text-3xl">Analytics</h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500">
              Trusted operational signals for attendance, collections, school growth, and data quality. Analytics never
              mutates academic or financial records.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Analytics range">
            {ranges.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setRange(value)}
                className={cn(
                  "min-h-10 rounded-xl px-4 text-xs font-bold transition",
                  range === value
                    ? "bg-primary-600 text-white shadow-sm"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                )}
              >
                {value}d
              </button>
            ))}
            <Button
              size="sm"
              variant="outline"
              disabled={!trendSeries.length}
              onClick={exportTrendCsv}
              className="min-h-10"
            >
              <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => overview.refetch()}
              disabled={overview.isFetching}
              className="min-h-10"
            >
              <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", overview.isFetching && "animate-spin")} aria-hidden="true" />
              Refresh
            </Button>
          </div>
        </div>
      </header>

      {overview.isError ? (
        <Card>
          <CardContent className="p-8 text-center">
            <AlertTriangle className="mx-auto h-6 w-6 text-amber-500" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-slate-800">Analytics could not be loaded.</p>
            <Button size="sm" className="mt-4" onClick={() => overview.refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Primary Executive KPI Strip */}
          <section aria-label="Analytics snapshot" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Metric
              title="Active Students"
              value={snapshot?.activeStudents ?? 0}
              note={`Ratio ${derived.studentTeacherRatio} · ${snapshot?.activeTeachers ?? 0} faculty`}
              icon={<Users className="h-5 w-5" />}
              tone="bg-blue-50 text-blue-700"
              loading={overview.isLoading}
            />
            <Metric
              title="Attendance Rate"
              value={snapshot?.attendanceRate ?? 0}
              formatter={(v) => `${v.toFixed(1)}%`}
              note={`Window average (${range} days)`}
              icon={<GraduationCap className="h-5 w-5" />}
              tone="bg-emerald-50 text-emerald-700"
              loading={overview.isLoading}
            />
            <Metric
              title={`Collection (${range}d)`}
              value={snapshot?.collection ?? 0}
              formatter={(v) => formatCurrency(Math.round(v))}
              note={`Avg ${formatCurrency(derived.avgDailyCollection)}/day`}
              icon={<DollarSign className="h-5 w-5" />}
              tone="bg-primary-50 text-primary-700"
              loading={overview.isLoading}
            />
            <Metric
              title="Fee Outstanding"
              value={snapshot?.feeOutstanding ?? 0}
              formatter={(v) => formatCurrency(Math.round(v))}
              note={`${derived.feeCollectionRate}% of ${formatCurrency(snapshot?.feeDue ?? 0)} collected`}
              icon={<AlertTriangle className="h-5 w-5" />}
              tone="bg-amber-50 text-amber-700"
              loading={overview.isLoading}
            />
          </section>

          {/* Annual Fee Recovery Bar + Campus Structure Pills */}
          {!overview.isLoading && snapshot && (
            <Card>
              <CardContent className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-slate-700">
                      Academic Year Fee Recovery ({formatCurrency(snapshot.feePaid)} / {formatCurrency(snapshot.feeDue)})
                    </span>
                    <span className="font-bold text-emerald-700">{derived.feeCollectionRate}%</span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{ width: `${derived.feeCollectionRate}%` }}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 lg:border-l lg:border-slate-200 lg:pl-5">
                  <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                    <UserCheck className="h-4 w-4 text-primary-600" />
                    <span>{snapshot.activeTeachers} Active Teachers</span>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                    <Building2 className="h-4 w-4 text-violet-600" />
                    <span>{snapshot.classes} Classes</span>
                  </div>
                  {derived.peakCollection && (
                    <Badge variant="success">
                      Peak {derived.peakCollection.date.slice(5)}: {formatCurrency(derived.peakCollection.collection)}
                    </Badge>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Trend Charts */}
          <section className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Attendance Trend</h2>
                  <p className="mt-0.5 text-xs text-slate-500">Daily school-wide presence rate ({range}d window)</p>
                </div>
                <Badge variant="info">{snapshot?.attendanceRate ?? 0}% overall</Badge>
              </CardHeader>
              <CardContent>
                <div className="h-72">
                  {overview.isLoading ? (
                    <Placeholder />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={trendSeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                        <defs>
                          <linearGradient id="analyticsAttGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="var(--chart-primary)" stopOpacity={0.25} />
                            <stop offset="95%" stopColor="var(--chart-primary)" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} minTickGap={18} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                        <Tooltip formatter={(val) => [`${val}%`, "Attendance"]} />
                        <Area
                          type="monotone"
                          dataKey="attendanceRate"
                          stroke="var(--chart-primary)"
                          strokeWidth={2.5}
                          fill="url(#analyticsAttGrad)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Daily Collections</h2>
                  <p className="mt-0.5 text-xs text-slate-500">Collected payment value per day ({range}d window)</p>
                </div>
                <Badge variant="success">{formatCurrency(snapshot?.collection ?? 0)}</Badge>
              </CardHeader>
              <CardContent>
                <div className="h-72">
                  {overview.isLoading ? (
                    <Placeholder />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={trendSeries} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                        <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} minTickGap={18} />
                        <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                        <Tooltip formatter={(value) => [formatCurrency(Number(value)), "Collection"]} />
                        <Bar dataKey="collection" fill="var(--chart-success)" radius={[5, 5, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>
          </section>

          {/* Data Quality + Fee Status Exposure */}
          <section className="grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Data Quality Hygiene</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Safe aggregate integrity checks before relying on reports
                    </p>
                  </div>
                  <Badge variant={derived.qualityIssues === 0 ? "success" : "warning"}>{qualityLabel}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <QualityItem
                    label="Missing class"
                    value={quality?.activeStudentsMissingClass ?? 0}
                    to="/students"
                  />
                  <QualityItem
                    label="Missing section"
                    value={quality?.activeStudentsMissingSection ?? 0}
                    to="/students"
                  />
                  <QualityItem
                    label="Attendance duplicates"
                    value={quality?.attendanceRecordsWithDuplicateStudents ?? 0}
                    to="/attendance"
                  />
                </div>
                {data?.generatedAt && (
                  <p className="text-[11px] text-slate-400">
                    Snapshot generated {formatDateTime(data.generatedAt)}
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Fee Status Exposure</h2>
                  <p className="mt-0.5 text-xs text-slate-500">Current academic-year balance by status</p>
                </div>
                <Link to="/reports" className="text-xs font-bold text-primary-700 hover:underline">
                  Full ledger →
                </Link>
              </CardHeader>
              <CardContent>
                {overview.isLoading ? (
                  <Placeholder />
                ) : feeStatus.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-400">No fee status data available.</p>
                ) : (
                  <div className="space-y-3">
                    <div className="h-36">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={feeStatus} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                          <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#475569" }} axisLine={false} tickLine={false} />
                          <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                          <Tooltip formatter={(value) => [formatCurrency(Number(value)), "Outstanding"]} />
                          <Bar dataKey="outstanding" fill="var(--chart-warning)" radius={[5, 5, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {feeStatus.map((item: any) => (
                        <div
                          key={item.status}
                          className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2"
                        >
                          <span className="text-xs font-bold capitalize text-slate-700">{item.label}</span>
                          <span className="text-xs font-bold tabular-nums text-slate-600">
                            {item.count} · {formatCurrency(item.outstanding)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          {/* AI-Assisted Review */}
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <BrainCircuit className="h-4 w-4 text-primary-600" aria-hidden="true" />
                    <h2 className="text-sm font-bold text-slate-900">AI-Assisted Signal Review</h2>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Optional, non-authoritative suggestions derived strictly from aggregate tenant metrics.
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => void insights.refetch()}
                  loading={insights.isFetching}
                  disabled={!aiStatus.data?.enabled}
                >
                  <BrainCircuit className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  {insights.isFetching ? "Reviewing..." : "Review signals"}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {!aiStatus.data?.enabled ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-sm text-slate-500">
                  AI assistance is disabled for this environment. Deterministic analytics above remain fully available.
                </div>
              ) : insights.data?.insights?.length ? (
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {insights.data.insights.map((item: any) => (
                    <div key={item.title} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                        <Badge variant="secondary">{item.confidence}</Badge>
                      </div>
                      <p className="mt-2 text-xs leading-5 text-slate-600">{item.summary}</p>
                      <ul className="mt-3 space-y-1.5">
                        {item.actions.map((action: string) => (
                          <li key={action} className="flex gap-2 text-xs leading-5 text-slate-600">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                            {action}
                          </li>
                        ))}
                      </ul>
                      <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.11em] text-slate-400">
                        Sources: {item.sources.join(", ")}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-sm text-slate-500">
                  AI review is opt-in. Click <strong>Review signals</strong> after choosing your analytics window.
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function Metric({
  title,
  value,
  formatter,
  note,
  icon,
  tone,
  loading,
}: {
  title: string;
  value: number;
  formatter?: (val: number) => string;
  note: string;
  icon: React.ReactNode;
  tone: string;
  loading: boolean;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">{title}</p>
            {loading ? (
              <div className="mt-3 h-8 w-24 animate-pulse rounded-lg bg-slate-200" aria-hidden="true" />
            ) : (
              <p className="mt-2 text-2xl font-extrabold tracking-[-0.03em] text-slate-950 tabular-nums">
                <SpringNumber value={value} formatter={formatter} />
              </p>
            )}
            <p className="mt-1 truncate text-xs text-slate-500">{note}</p>
          </div>
          <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", tone)} aria-hidden="true">
            {icon}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function QualityItem({ label, value, to }: { label: string; value: number; to: string }) {
  const hasIssue = value > 0;
  return (
    <Link
      to={to}
      className={cn(
        "group block rounded-xl border p-4 transition",
        hasIssue
          ? "border-amber-200 bg-amber-50/60 hover:border-amber-300"
          : "border-slate-100 bg-slate-50/70 hover:border-slate-200",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-600">{label}</p>
        <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 transition group-hover:text-primary-600" />
      </div>
      <p className={cn("mt-2 text-xl font-extrabold", hasIssue ? "text-amber-800" : "text-slate-900")}>{value}</p>
    </Link>
  );
}

function Placeholder() {
  return <div className="h-full min-h-52 animate-pulse rounded-xl bg-slate-100" aria-hidden="true" />;
}
