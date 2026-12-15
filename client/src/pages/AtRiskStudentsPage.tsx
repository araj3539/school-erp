import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowUpRight,
  Download,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  Users,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Badge } from "../components/ui/Badge";
import { SpringNumber } from "../components/motion/SpringNumber";
import api from "../lib/api";
import { useUIStore } from "../store/uiStore";
import { cn } from "../utils";

interface AtRiskItem {
  student: {
    _id: string;
    admissionNo: string;
    firstName: string;
    lastName: string;
    classId?: { _id: string; displayName?: string; name?: string };
    sectionId?: { _id: string; name?: string };
  };
  score: number;
  level: "watch" | "intervention";
  factors: string[];
}

export default function AtRiskStudentsPage() {
  const addToast = useUIStore((state) => state.addToast);
  const [search, setSearch] = useState("");
  const [levelFilter, setLevelFilter] = useState<"all" | "intervention" | "watch">("all");
  const [classFilter, setClassFilter] = useState("");

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["students", "at-risk"],
    queryFn: async () => (await api.get("/students/at-risk")).data,
  });

  const students = (data?.students ?? []) as AtRiskItem[];
  const academicYear = data?.academicYear;

  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of students) {
      if (item.student.classId?._id) {
        map.set(
          item.student.classId._id,
          item.student.classId.displayName || item.student.classId.name || "Class",
        );
      }
    }
    return Array.from(map.entries());
  }, [students]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((item) => {
      if (levelFilter !== "all" && item.level !== levelFilter) return false;
      if (classFilter && item.student.classId?._id !== classFilter) return false;
      if (!q) return true;
      const fullName = `${item.student.firstName} ${item.student.lastName}`.toLowerCase();
      return (
        fullName.includes(q) ||
        item.student.admissionNo.toLowerCase().includes(q) ||
        item.factors.some((f) => f.toLowerCase().includes(q))
      );
    });
  }, [students, search, levelFilter, classFilter]);

  const interventionCount = students.filter((s) => s.level === "intervention").length;
  const watchCount = students.filter((s) => s.level === "watch").length;
  const averageScore = students.length
    ? Math.round(students.reduce((sum, s) => sum + s.score, 0) / students.length)
    : 0;

  const exportCsv = () => {
    if (!filtered.length) return;
    const header = ["Admission No", "Student", "Class", "Section", "Risk Level", "Score", "Support Signals"];
    const rows = filtered.map((item) => [
      item.student.admissionNo,
      `${item.student.firstName} ${item.student.lastName}`,
      item.student.classId?.displayName || item.student.classId?.name || "-",
      item.student.sectionId?.name || "-",
      item.level.toUpperCase(),
      String(item.score),
      item.factors.join(" | "),
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "at-risk-students-review.csv";
    link.click();
    URL.revokeObjectURL(url);
    addToast("At-risk student list exported.", "success");
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary-700">
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Student Success · Early Warning Center</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            Students needing attention
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Transparent, explainable support signals combining 30-day attendance, published exam performance, and open
            behaviour incidents{academicYear?.name ? ` (${academicYear.name})` : ""}. Always verify underlying records
            before intervening.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" loading={isFetching} onClick={() => refetch()}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Recalculate
          </Button>
          <Button size="sm" variant="outline" disabled={!filtered.length} onClick={exportCsv}>
            <Download className="mr-1.5 h-3.5 w-3.5" />
            Export CSV
          </Button>
        </div>
      </header>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total Flagged", value: students.length, note: "Risk score >= 25", icon: Users, tone: "bg-slate-100 text-slate-700" },
          { label: "Intervention Priority", value: interventionCount, note: "Score 50+ (immediate review)", icon: ShieldAlert, tone: "bg-rose-50 text-rose-700" },
          { label: "Watchlist", value: watchCount, note: "Score 25–49 (monitor)", icon: AlertTriangle, tone: "bg-amber-50 text-amber-700" },
          { label: "Avg Risk Index", value: averageScore, note: "Across flagged cohort", icon: TrendingDown, tone: "bg-primary-50 text-primary-700" },
        ].map(({ label, value, note, icon: Icon, tone }) => (
          <Card key={label}>
            <CardContent className="flex items-start justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
                <p className="mt-1.5 text-2xl font-bold text-slate-950">
                  <SpringNumber value={value} />
                </p>
                <p className="mt-1 text-xs text-slate-500">{note}</p>
              </div>
              <div className={cn("flex h-10 w-10 items-center justify-center rounded-xl", tone)}>
                <Icon className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-3">
          <Input
            aria-label="Search flagged students"
            placeholder="Search name, admission no, or signal..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
          <Select
            aria-label="Filter by class"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
          >
            <option value="">All classes</option>
            {classOptions.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </Select>
          <div className="flex items-center gap-1.5">
            {(["all", "intervention", "watch"] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                className={cn(
                  "flex-1 rounded-xl border px-3 py-2 text-xs font-bold capitalize transition",
                  levelFilter === lvl
                    ? "border-primary-600 bg-primary-600 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                )}
              >
                {lvl}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Body */}
      {isLoading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      ) : isError ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="font-semibold text-rose-700">Unable to load student support signals.</p>
            <Button className="mt-4" size="sm" variant="outline" onClick={() => refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : !students.length ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center sm:flex-row sm:justify-center sm:text-left">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <p className="text-base font-bold text-slate-900">All clear — no current risk signals</p>
              <p className="mt-0.5 text-sm text-slate-500">
                No active student crossed the configured attendance, academic, or behaviour threshold.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : !filtered.length ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-slate-500">
            No flagged students match the current search or filter.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filtered.map((item) => {
            const isIntervention = item.level === "intervention";
            return (
              <Card key={item.student._id} className="flex flex-col overflow-hidden">
                <CardHeader className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold text-slate-950">
                        {item.student.firstName} {item.student.lastName}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {item.student.admissionNo} · {item.student.classId?.displayName || item.student.classId?.name || "Unassigned"}
                        {item.student.sectionId?.name ? ` · Section ${item.student.sectionId.name}` : ""}
                      </p>
                    </div>
                    <Badge variant={isIntervention ? "danger" : "warning"}>
                      {isIntervention ? "Intervention" : "Watch"} · {item.score}/100
                    </Badge>
                  </div>

                  {/* Risk Score Bar */}
                  <div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
                          isIntervention ? "bg-rose-500" : "bg-amber-500",
                        )}
                        style={{ width: `${Math.min(100, item.score)}%` }}
                      />
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-4">
                  <div className="space-y-2">
                    {item.factors.map((factor) => (
                      <div
                        key={factor}
                        className="flex items-start gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-sm text-slate-700"
                      >
                        <AlertTriangle
                          className={cn(
                            "mt-0.5 h-4 w-4 shrink-0",
                            isIntervention ? "text-rose-600" : "text-amber-600",
                          )}
                        />
                        <span>{factor}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <span className="flex items-center gap-1.5 text-xs text-slate-500">
                      <TrendingDown className="h-3.5 w-3.5" />
                      Verify records before action
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <Link
                        to={`/students/${item.student._id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-primary-700 transition hover:bg-primary-50"
                      >
                        Student 360
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                      <Link
                        to="/behaviour"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                      >
                        Behaviour Log
                      </Link>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
