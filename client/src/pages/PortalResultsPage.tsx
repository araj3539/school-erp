import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Award, CheckCircle2, Download, FileText, Search, Trophy, TrendingUp } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Input } from "../components/ui/Input";
import { SpringNumber } from "../components/motion/SpringNumber";
import { summarizePortalResults } from "../components/portal/portalHelpers";
import api, { getApiErrorMessage } from "../lib/api";
import { useAuth } from "../hooks";
import { useUIStore } from "../store/uiStore";
import { cn, formatDate } from "../utils";

export default function PortalResultsPage() {
  const { user } = useAuth();
  const addToast = useUIStore((state) => state.addToast);
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const childId = params.get("childId") || "";
  const isParent = user?.role === "parent";

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["portal-results", user?.role, childId],
    queryFn: async () =>
      (await api.get(`/portal/results${isParent && childId ? `?childId=${encodeURIComponent(childId)}` : ""}`)).data,
  });

  const results = useMemo(() => (data?.results ?? []) as any[], [data?.results]);
  const students = (data?.students ?? []) as any[];
  const selectedStudentId = childId || data?.selectedStudentId || "";

  const filteredResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return results;
    return results.filter(
      (r) =>
        `${r.examName} ${r.examType} ${r.studentName} ${r.grade}`.toLowerCase().includes(q) ||
        (r.marks ?? []).some((m: any) => String(m.subject).toLowerCase().includes(q)),
    );
  }, [results, search]);

  const summary = useMemo(() => summarizePortalResults(filteredResults), [filteredResults]);

  const downloadReport = async (result: any) => {
    setDownloadingId(result._id);
    try {
      const response = await api.get(`/exams/results/${result._id}/report-card`, { responseType: "blob" });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      const safeName = `${result.examName || "report"}-${result.studentName || "card"}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-");
      link.download = `${safeName}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
      addToast("Report card PDF downloaded.", "success");
    } catch (error) {
      addToast(getApiErrorMessage(error, "Unable to download report card."), "error");
    } finally {
      setDownloadingId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-3xl bg-slate-200" />
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="h-52 animate-pulse rounded-2xl bg-slate-200" />
          <div className="h-52 animate-pulse rounded-2xl bg-slate-200" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="font-semibold text-rose-700">Results are unavailable right now.</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => refetch()}>
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary-700">Academic Record</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-950 sm:text-3xl">Results</h1>
          <p className="mt-1 text-sm text-slate-600">
            Published exam scores, performance trends, and official downloadable PDF report cards.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Search exam results"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search exam or subject..."
            className="w-full sm:w-60"
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>
      </header>

      {isParent && students.length > 1 && (
        <Card>
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-sm font-bold text-slate-950">Selected child</h2>
            <div className="w-full sm:w-72">
              <label className="sr-only" htmlFor="results-child">
                Choose a child
              </label>
              <select
                id="results-child"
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

      {/* KPI Strip */}
      {results.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Published Exams", value: summary.count, icon: Award, tone: "bg-slate-100 text-slate-700" },
            { label: "Average Score", value: summary.averagePercentage, suffix: "%", icon: TrendingUp, tone: "bg-primary-50 text-primary-700" },
            { label: "Best Score", value: summary.bestPercentage, suffix: "%", icon: Trophy, tone: "bg-amber-50 text-amber-700" },
            { label: "Passed", value: summary.passCount, icon: CheckCircle2, tone: "bg-emerald-50 text-emerald-700" },
          ].map(({ label, value, suffix = "", icon: Icon, tone }) => (
            <Card key={label}>
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
                  <p className="mt-1.5 text-2xl font-bold text-slate-950">
                    <SpringNumber value={value} formatter={(v) => `${suffix ? v.toFixed(1) : Math.round(v)}${suffix}`} />
                  </p>
                </div>
                <div className={cn("flex h-10 w-10 items-center justify-center rounded-xl", tone)}>
                  <Icon className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Score Trend Chart */}
      {summary.trend.length > 1 && (
        <Card>
          <CardHeader>
            <h2 className="text-sm font-bold text-slate-900">Exam Percentage Progression</h2>
            <p className="text-xs text-slate-500">Chronological performance across published assessments</p>
          </CardHeader>
          <CardContent>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.trend} margin={{ top: 6, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#475569" }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(val) => [`${val}%`, "Percentage"]} />
                  <Bar dataKey="percentage" fill="var(--chart-primary)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Result Cards */}
      {filteredResults.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Award className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 font-semibold text-slate-900">No published results yet</p>
            <p className="mt-1 text-sm text-slate-500">Published results will appear here when released by the school.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filteredResults.map((result: any) => (
            <Card key={result._id} className="overflow-hidden">
              <CardHeader>
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      {result.examType || "Examination"}
                      {result.publishedAt ? ` · ${formatDate(result.publishedAt)}` : ""}
                    </p>
                    <h2 className="mt-1 truncate text-lg font-bold text-slate-950">{result.examName}</h2>
                    <p className="text-xs text-slate-500">
                      {result.studentName} · {result.class}
                      {result.section ? ` · Sec ${result.section}` : ""}
                    </p>
                  </div>
                  <Badge variant={result.outcome === "pass" ? "success" : "danger"}>
                    {result.grade} · {result.percentage}%
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/40">
                  {(result.marks ?? []).map((mark: any) => (
                    <div key={mark.subject} className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
                      <span className="font-medium text-slate-700">{mark.subject}</span>
                      <span
                        className={cn(
                          "font-bold tabular-nums",
                          mark.absent ? "text-rose-600" : "text-slate-950",
                        )}
                      >
                        {mark.absent ? "Absent" : mark.value}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-sm text-slate-500">
                    Total: <strong className="text-slate-950">{result.obtainedMarks}</strong> / {result.totalMarks}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    loading={downloadingId === result._id}
                    onClick={() => downloadReport(result)}
                  >
                    <Download className="mr-1.5 h-4 w-4" />
                    Report Card PDF
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-slate-400">
        <FileText className="h-4 w-4" />
        Only school-verified published academic results are shown.
      </div>
    </div>
  );
}
