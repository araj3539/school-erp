import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock3,
  DollarSign,
  Download,
  FileBarChart,
  FileSpreadsheet,
  Layers,
  Scale,
  Search,
  Users,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Table } from "../components/ui/Table";
import { Badge } from "../components/ui/Badge";
import { SegmentedTabs } from "../components/motion/SegmentedTabs";
import { SpringNumber } from "../components/motion/SpringNumber";
import {
  buildCsvDocument,
  computeAttendanceReportSummary,
  computeFeeReportSummary,
  getPresetDateRange,
  type AttendanceReportItem,
  type FeeReportItem,
} from "../components/reports/reportHelpers";
import api, { getApiErrorMessage } from "../lib/api";
import { useUIStore } from "../store/uiStore";
import { cn, formatCurrency, formatDate, localCalendarDate } from "../utils";

function LoadingState() {
  return (
    <div className="space-y-3" aria-label="Loading report">
      {[1, 2, 3, 4].map((item) => (
        <div key={item} className="h-12 animate-pulse rounded-xl bg-slate-100" />
      ))}
    </div>
  );
}

function ReportError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">
      <p className="font-semibold">We couldn't load this report.</p>
      <p className="mt-1 text-rose-700">Refresh the report and try again. Your current filters have been preserved.</p>
      <Button className="mt-4" size="sm" variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

export default function ReportsPage() {
  const { addToast } = useUIStore();
  const today = useMemo(() => localCalendarDate(), []);

  const [activeTab, setActiveTab] = useState("students");
  const [page, setPage] = useState(1);
  const [studentSearch, setStudentSearch] = useState("");
  const [feeSearch, setFeeSearch] = useState("");
  const [dateRange, setDateRange] = useState({ start: "", end: "" });
  const [agingBucket, setAgingBucket] = useState("");
  const [exportingKey, setExportingKey] = useState<string | null>(null);

  // Export center parameters for parameterized Excel workbooks
  const [expClassId, setExpClassId] = useState("");
  const [expSectionId, setExpSectionId] = useState("");
  const [expStartDate, setExpStartDate] = useState(() => getPresetDateRange("30d", today).start);
  const [expEndDate, setExpEndDate] = useState(today);
  const [expExamId, setExpExamId] = useState("");

  const studentsQuery = useQuery({
    queryKey: ["reports", "students", page, studentSearch],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (studentSearch) params.set("search", studentSearch);
      return (await api.get(`/reports/students?${params.toString()}`)).data;
    },
  });

  const attendanceQuery = useQuery({
    queryKey: ["reports", "attendance", page, dateRange],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (dateRange.start) params.set("startDate", dateRange.start);
      if (dateRange.end) params.set("endDate", dateRange.end);
      return (await api.get(`/reports/attendance?${params.toString()}`)).data;
    },
  });

  const feesQuery = useQuery({
    queryKey: ["reports", "fees", page, feeSearch],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (feeSearch) params.set("search", feeSearch);
      return (await api.get(`/reports/fees?${params.toString()}`)).data;
    },
  });

  const defaultersQuery = useQuery({
    queryKey: ["reports", "fee-defaulters", page, agingBucket],
    enabled: activeTab === "defaulters",
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (agingBucket) params.set("agingBucket", agingBucket);
      return (await api.get(`/reports/fee-defaulters?${params.toString()}`)).data;
    },
  });

  const ledgerQuery = useQuery({
    queryKey: ["reports", "fee-ledger"],
    enabled: activeTab === "ledger",
    queryFn: async () => (await api.get("/reports/fee-ledger")).data,
  });

  const exceptionsQuery = useQuery({
    queryKey: ["reports", "reconciliation-exceptions"],
    enabled: activeTab === "exports",
    queryFn: async () => (await api.get("/reports/reconciliation-exceptions?limit=15")).data,
  });

  const classesQuery = useQuery({
    queryKey: ["reports", "classes"],
    enabled: activeTab === "exports",
    queryFn: async () => (await api.get("/academics/classes?limit=100")).data,
  });

  const sectionsQuery = useQuery({
    queryKey: ["reports", "sections", expClassId],
    enabled: activeTab === "exports" && !!expClassId,
    queryFn: async () => (await api.get(`/academics/sections?classId=${expClassId}`)).data,
  });

  const examsQuery = useQuery({
    queryKey: ["reports", "published-exams"],
    enabled: activeTab === "exports",
    queryFn: async () => (await api.get("/exams?status=published&limit=100")).data,
  });

  const students = studentsQuery.data?.data ?? [];
  const attendance = (attendanceQuery.data?.data ?? []) as AttendanceReportItem[];
  const fees = (feesQuery.data?.data ?? []) as FeeReportItem[];
  const defaulters = defaultersQuery.data?.data ?? [];
  const ledgerByHead = ledgerQuery.data?.byHead ?? [];
  const ledgerTotals = ledgerQuery.data?.totals ?? null;
  const exceptions = exceptionsQuery.data?.data ?? [];

  const attendanceSummary = useMemo(() => computeAttendanceReportSummary(attendance), [attendance]);
  const feeSummary = useMemo(() => computeFeeReportSummary(fees), [fees]);

  const ledgerChartData = useMemo(
    () =>
      ledgerByHead.map((row: any) => ({
        name: row.feeHead?.name || row.feeHead?.code || "Head",
        totalDue: Number(row.totalDue || 0),
        paid: Number(row.paid || 0),
        balance: Number(row.balance || 0),
      })),
    [ledgerByHead],
  );

  const downloadExcelWorkbook = async (type: string, params: Record<string, string> = {}, filename?: string) => {
    setExportingKey(type);
    try {
      const response = await api.get("/reports/export", {
        params: { type, ...params },
        responseType: "blob",
      });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename || `${type}-report.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
      addToast(`Exported ${type.replace(/-/g, " ")} workbook.`, "success");
    } catch (error) {
      addToast(getApiErrorMessage(error, "Unable to export workbook."), "error");
    } finally {
      setExportingKey(null);
    }
  };

  const exportAttendanceCsv = () => {
    if (!attendance.length) {
      addToast("No attendance rows in the current view to export.", "info");
      return;
    }
    const csv = buildCsvDocument(
      ["Date", "Class", "Section", "Total", "Present", "Absent", "Late"],
      attendance.map((a) => [
        formatDate(a.date),
        a.classId?.displayName || a.classId?.name || "-",
        a.sectionId?.name || "-",
        a.records?.length ?? 0,
        a.records?.filter((r) => r.status === "present").length ?? 0,
        a.records?.filter((r) => r.status === "absent").length ?? 0,
        a.records?.filter((r) => r.status === "late").length ?? 0,
      ]),
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `attendance-report-${today}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    addToast("Attendance report downloaded as CSV.", "success");
  };

  const studentColumns = [
    { key: "admissionNo", header: "Admission No" },
    {
      key: "firstName",
      header: "Name",
      render: (s: any) => (
        <span className="font-semibold text-slate-900">
          {s.firstName} {s.lastName}
        </span>
      ),
    },
    { key: "classId", header: "Class", render: (s: any) => s.classId?.displayName || s.classId?.name || "—" },
    { key: "sectionId", header: "Section", render: (s: any) => s.sectionId?.name || "—" },
    { key: "gender", header: "Gender" },
    { key: "phone", header: "Phone" },
    {
      key: "status",
      header: "Status",
      render: (s: any) => <Badge variant={s.status === "active" ? "success" : "danger"}>{s.status}</Badge>,
    },
    { key: "admissionDate", header: "Admission Date", render: (s: any) => formatDate(s.admissionDate) },
  ];

  const attendanceColumns = [
    { key: "date", header: "Date", render: (a: any) => <span className="font-semibold">{formatDate(a.date)}</span> },
    { key: "classId", header: "Class", render: (a: any) => a.classId?.displayName || a.classId?.name || "—" },
    { key: "sectionId", header: "Section", render: (a: any) => a.sectionId?.name || "—" },
    { key: "total", header: "Total", render: (a: any) => a.records?.length || 0 },
    {
      key: "present",
      header: "Present",
      render: (a: any) => (
        <span className="font-semibold text-emerald-700">
          {a.records?.filter((r: any) => r.status === "present").length || 0}
        </span>
      ),
    },
    {
      key: "absent",
      header: "Absent",
      render: (a: any) => (
        <span className="font-semibold text-rose-700">
          {a.records?.filter((r: any) => r.status === "absent").length || 0}
        </span>
      ),
    },
    {
      key: "rate",
      header: "Rate",
      render: (a: any) => {
        const total = a.records?.length || 0;
        const pres = a.records?.filter((r: any) => r.status === "present" || r.status === "late").length || 0;
        const rate = total ? Math.round((pres / total) * 100) : 0;
        return <Badge variant={rate >= 80 ? "success" : rate >= 60 ? "warning" : "danger"}>{rate}%</Badge>;
      },
    },
  ];

  const feeColumns = [
    {
      key: "studentId",
      header: "Student",
      render: (f: any) => (
        <span className="font-semibold text-slate-900">
          {f.studentId?.firstName} {f.studentId?.lastName}
        </span>
      ),
    },
    { key: "feeStructureId", header: "Fee Type", render: (f: any) => f.feeStructureId?.feeType || "—" },
    { key: "totalDue", header: "Total Due", render: (f: any) => formatCurrency(f.totalDue || 0) },
    { key: "paidAmount", header: "Paid", render: (f: any) => formatCurrency(f.paidAmount || 0) },
    { key: "balance", header: "Balance", render: (f: any) => formatCurrency(f.balance || 0) },
    {
      key: "status",
      header: "Status",
      render: (f: any) => (
        <Badge variant={f.status === "paid" ? "success" : f.status === "overdue" ? "danger" : "warning"}>
          {f.status}
        </Badge>
      ),
    },
  ];

  const defaulterColumns = [
    {
      key: "student",
      header: "Student",
      render: (d: any) => (
        <div>
          <p className="font-semibold text-slate-900">
            {d.student?.firstName} {d.student?.lastName}
          </p>
          <p className="font-mono text-[11px] text-slate-500">{d.student?.admissionNo || "—"}</p>
        </div>
      ),
    },
    { key: "class", header: "Class", render: (d: any) => d.class?.displayName || d.class?.name || "—" },
    { key: "feeHead", header: "Fee Head", render: (d: any) => d.feeHead?.name || d.label || "—" },
    { key: "balance", header: "Overdue Balance", render: (d: any) => <span className="font-bold text-rose-700">{formatCurrency(d.balance || 0)}</span> },
    { key: "daysOverdue", header: "Days Overdue", render: (d: any) => `${d.daysOverdue ?? 0}d` },
    {
      key: "agingBucket",
      header: "Aging Bucket",
      render: (d: any) => <Badge variant="danger">{d.agingBucket || "Overdue"}</Badge>,
    },
  ];

  const activeData =
    activeTab === "students"
      ? studentsQuery.data
      : activeTab === "attendance"
        ? attendanceQuery.data
        : activeTab === "fees"
          ? feesQuery.data
          : activeTab === "defaulters"
            ? defaultersQuery.data
            : null;

  const renderPagination = () => {
    const pagination = activeData?.pagination;
    if (!pagination || pagination.totalPages <= 1) return null;
    return (
      <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-500">
          Page {pagination.page} of {pagination.totalPages} · {pagination.total} total
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
            disabled={page === pagination.totalPages}
          >
            Next
          </Button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary-700">
            <FileBarChart className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Insights · Executive Reporting & Export Center</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Reports</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Analyze student registers, daily attendance trends, fee collections, defaulter aging, and export official
            management workbooks.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
          <Calendar className="h-4 w-4 text-primary-600" aria-hidden="true" />
          Live tenant reporting · {today}
        </div>
      </header>

      {/* Top KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Student Records",
            value: studentsQuery.data?.pagination?.total ?? 0,
            hint: "School enrollment register",
            icon: Users,
            tone: "bg-slate-100 text-slate-700",
          },
          {
            label: "Attendance Rate",
            value: attendanceSummary.rate,
            formatter: (v: number) => `${Math.round(v)}%`,
            hint: `${attendanceSummary.present} present · ${attendanceSummary.absent} absent`,
            icon: CheckCircle2,
            tone: "bg-emerald-50 text-emerald-700",
          },
          {
            label: "Collected in View",
            value: feeSummary.paid,
            formatter: (v: number) => formatCurrency(Math.round(v)),
            hint: `${feeSummary.collectionRate}% of ${formatCurrency(feeSummary.totalDue)} due`,
            icon: DollarSign,
            tone: "bg-primary-50 text-primary-700",
          },
          {
            label: "Outstanding in View",
            value: feeSummary.balance,
            formatter: (v: number) => formatCurrency(Math.round(v)),
            hint: `${feeSummary.statusCounts.overdue ?? 0} overdue fee row(s)`,
            icon: Clock3,
            tone: "bg-amber-50 text-amber-700",
          },
        ].map(({ label, value, formatter, hint, icon: Icon, tone }) => (
          <Card key={label}>
            <CardContent className="flex items-start justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
                <p className="mt-1.5 text-2xl font-bold text-slate-950">
                  <SpringNumber value={Number(value) || 0} formatter={formatter} />
                </p>
                <p className="mt-1 text-xs text-slate-500">{hint}</p>
              </div>
              <div className={cn("flex h-10 w-10 items-center justify-center rounded-xl", tone)}>
                <Icon className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Tabs */}
      <SegmentedTabs
        items={[
          { value: "students", label: "Students" },
          { value: "attendance", label: "Attendance" },
          { value: "fees", label: "Fees" },
          { value: "defaulters", label: "Defaulters" },
          { value: "ledger", label: "Fee Ledger" },
          { value: "exports", label: "Export Center" },
        ]}
        value={activeTab}
        onChange={(next) => {
          setActiveTab(next);
          setPage(1);
        }}
        className="w-full"
      />

      {/* TAB 1: STUDENTS */}
      {activeTab === "students" && (
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-950">Student Register</h2>
                <p className="mt-0.5 text-xs text-slate-500">Search admissions and export the full school student workbook.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Input
                  placeholder="Search students..."
                  value={studentSearch}
                  onChange={(e) => {
                    setStudentSearch(e.target.value);
                    setPage(1);
                  }}
                  className="w-full sm:w-64"
                  leftIcon={<Search className="h-4 w-4" />}
                />
                <Button
                  variant="outline"
                  loading={exportingKey === "students"}
                  onClick={() => downloadExcelWorkbook("students")}
                >
                  <Download className="mr-1.5 h-4 w-4" />
                  Export Excel
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {studentsQuery.isLoading ? (
              <LoadingState />
            ) : studentsQuery.isError ? (
              <ReportError onRetry={() => studentsQuery.refetch()} />
            ) : (
              <>
                <Table
                  data={students}
                  columns={studentColumns}
                  keyExtractor={(s) => s._id}
                  emptyMessage="No students found for this search."
                />
                {renderPagination()}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 2: ATTENDANCE */}
      {activeTab === "attendance" && (
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-950">Attendance Register & Trend</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Filter by date range or preset window, inspect daily attendance rates, and export CSV.
                  </p>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  {(
                    [
                      { id: "7d", label: "7d" },
                      { id: "30d", label: "30d" },
                      { id: "month", label: "This Month" },
                    ] as const
                  ).map((preset) => (
                    <Button
                      key={preset.id}
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setDateRange(getPresetDateRange(preset.id, today));
                        setPage(1);
                      }}
                    >
                      {preset.label}
                    </Button>
                  ))}
                  <Input
                    label="From"
                    type="date"
                    value={dateRange.start}
                    onChange={(e) => {
                      setDateRange((prev) => ({ ...prev, start: e.target.value }));
                      setPage(1);
                    }}
                    className="w-36"
                  />
                  <Input
                    label="To"
                    type="date"
                    value={dateRange.end}
                    onChange={(e) => {
                      setDateRange((prev) => ({ ...prev, end: e.target.value }));
                      setPage(1);
                    }}
                    className="w-36"
                  />
                  <Button variant="outline" onClick={exportAttendanceCsv}>
                    <Download className="mr-1.5 h-4 w-4" />
                    Export CSV
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              {attendanceSummary.dailySeries.length > 0 && (
                <div className="rounded-2xl border border-slate-100 bg-slate-50/60 p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Daily Attendance Rate (%)</p>
                    <Badge variant="info">{attendanceSummary.rate}% average</Badge>
                  </div>
                  <div className="h-52">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={attendanceSummary.dailySeries} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                        <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                        <Tooltip formatter={(val) => [`${val}%`, "Rate"]} />
                        <Bar dataKey="rate" fill="var(--chart-primary)" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <p className="text-xs font-semibold text-slate-500">Total Entries</p>
                  <p className="mt-1 text-xl font-bold text-slate-950">{attendanceSummary.total}</p>
                </div>
                <div className="rounded-xl bg-emerald-50 p-3.5">
                  <p className="text-xs font-semibold text-emerald-700">Present</p>
                  <p className="mt-1 text-xl font-bold text-emerald-800">{attendanceSummary.present}</p>
                </div>
                <div className="rounded-xl bg-rose-50 p-3.5">
                  <p className="text-xs font-semibold text-rose-700">Absent</p>
                  <p className="mt-1 text-xl font-bold text-rose-800">{attendanceSummary.absent}</p>
                </div>
                <div className="rounded-xl bg-amber-50 p-3.5">
                  <p className="text-xs font-semibold text-amber-700">Late / Half / Leave</p>
                  <p className="mt-1 text-xl font-bold text-amber-800">
                    {attendanceSummary.late + attendanceSummary.halfDay + attendanceSummary.onLeave}
                  </p>
                </div>
              </div>

              {attendanceQuery.isLoading ? (
                <LoadingState />
              ) : attendanceQuery.isError ? (
                <ReportError onRetry={() => attendanceQuery.refetch()} />
              ) : (
                <>
                  <Table
                    data={attendance}
                    columns={attendanceColumns}
                    keyExtractor={(a) => a._id}
                    emptyMessage="No attendance records found for this range."
                  />
                  {renderPagination()}
                </>
              )}

              {attendanceSummary.absent > 0 && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
                  <XCircle className="h-4 w-4 shrink-0" />
                  Attendance includes {attendanceSummary.absent} absent entry(ies); verify exceptions before sharing.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: FEES */}
      {activeTab === "fees" && (
        <Card>
          <CardHeader className="space-y-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-950">Fee Collection Register</h2>
                <p className="mt-0.5 text-xs text-slate-500">Inspect student fee balances and export collection sheets.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Input
                  placeholder="Search students..."
                  value={feeSearch}
                  onChange={(e) => {
                    setFeeSearch(e.target.value);
                    setPage(1);
                  }}
                  className="w-full sm:w-64"
                  leftIcon={<Search className="h-4 w-4" />}
                />
                <Button
                  variant="outline"
                  loading={exportingKey === "fees"}
                  onClick={() => downloadExcelWorkbook("fees")}
                >
                  <Download className="mr-1.5 h-4 w-4" />
                  Export Excel
                </Button>
              </div>
            </div>

            {feeSummary.totalDue > 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                  <span className="text-slate-700">
                    Collection Progress ({formatCurrency(feeSummary.paid)} of {formatCurrency(feeSummary.totalDue)})
                  </span>
                  <span className="font-bold text-emerald-700">{feeSummary.collectionRate}% collected</span>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${Math.min(100, feeSummary.collectionRate)}%` }}
                  />
                </div>
              </div>
            )}
          </CardHeader>
          <CardContent>
            {feesQuery.isLoading ? (
              <LoadingState />
            ) : feesQuery.isError ? (
              <ReportError onRetry={() => feesQuery.refetch()} />
            ) : (
              <>
                <Table
                  data={fees}
                  columns={feeColumns}
                  keyExtractor={(f) => f._id}
                  emptyMessage="No fee records found for this search."
                />
                {renderPagination()}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 4: FEE DEFAULTERS */}
      {activeTab === "defaulters" && (
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-950">Fee Defaulters & Aging</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Live overdue accounts grouped by aging bucket for parent follow-up.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  aria-label="Filter by aging bucket"
                  value={agingBucket}
                  onChange={(e) => {
                    setAgingBucket(e.target.value);
                    setPage(1);
                  }}
                  className="w-44"
                >
                  <option value="">All aging buckets</option>
                  <option value="0-30">0 – 30 days</option>
                  <option value="31-60">31 – 60 days</option>
                  <option value="61-90">61 – 90 days</option>
                  <option value="90+">90+ days</option>
                </Select>
                <Button
                  variant="outline"
                  loading={exportingKey === "fee-defaulters"}
                  onClick={() =>
                    downloadExcelWorkbook(
                      "fee-defaulters",
                      agingBucket ? { agingBucket } : {},
                      "fee-defaulters-report.xlsx",
                    )
                  }
                >
                  <Download className="mr-1.5 h-4 w-4" />
                  Export Defaulters Excel
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {defaultersQuery.isLoading ? (
              <LoadingState />
            ) : defaultersQuery.isError ? (
              <ReportError onRetry={() => defaultersQuery.refetch()} />
            ) : (
              <>
                <Table
                  data={defaulters}
                  columns={defaulterColumns}
                  keyExtractor={(d: any) => d._id || `${d.student?._id}-${d.feeHead?._id}-${d.dueDate}`}
                  emptyMessage="No overdue fee defaulters found."
                />
                {renderPagination()}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 5: FEE LEDGER BY HEAD */}
      {activeTab === "ledger" && (
        <div className="space-y-5">
          {ledgerTotals && (
            <div className="grid gap-4 sm:grid-cols-3">
              <Card>
                <CardContent className="p-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Billed</p>
                  <p className="mt-1.5 text-2xl font-bold text-slate-950">{formatCurrency(ledgerTotals.totalDue || 0)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Total Paid</p>
                  <p className="mt-1.5 text-2xl font-bold text-emerald-700">{formatCurrency(ledgerTotals.paid || 0)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-rose-700">Net Balance</p>
                  <p className="mt-1.5 text-2xl font-bold text-rose-700">{formatCurrency(ledgerTotals.balance || 0)}</p>
                </CardContent>
              </Card>
            </div>
          )}

          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-primary-600" />
                  <h2 className="text-base font-bold text-slate-950">Fee Ledger Summary by Head</h2>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">Compare billed vs collected revenue across fee heads.</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                loading={exportingKey === "fee-ledger"}
                onClick={() => downloadExcelWorkbook("fee-ledger")}
              >
                <Download className="mr-1.5 h-4 w-4" />
                Export Ledger Excel
              </Button>
            </CardHeader>
            <CardContent className="space-y-6">
              {ledgerQuery.isLoading ? (
                <LoadingState />
              ) : ledgerQuery.isError ? (
                <ReportError onRetry={() => ledgerQuery.refetch()} />
              ) : !ledgerByHead.length ? (
                <p className="py-12 text-center text-sm text-slate-500">No fee ledger entries found yet.</p>
              ) : (
                <>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={ledgerChartData} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                        <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                        <Tooltip formatter={(v) => formatCurrency(Number(v))} />
                        <Legend />
                        <Bar dataKey="totalDue" name="Total Due" fill="#94a3b8" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="paid" name="Collected" fill="var(--chart-success)" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          <th className="px-4 py-3">Fee Head</th>
                          <th className="px-4 py-3">Items</th>
                          <th className="px-4 py-3">Total Due</th>
                          <th className="px-4 py-3">Collected</th>
                          <th className="px-4 py-3">Outstanding</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {ledgerByHead.map((row: any, idx: number) => (
                          <tr key={row._id || idx} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 text-sm font-semibold text-slate-900">
                              {row.feeHead?.name || "General"}{" "}
                              {row.feeHead?.code && <span className="font-mono text-xs text-slate-400">({row.feeHead.code})</span>}
                            </td>
                            <td className="px-4 py-3 text-sm tabular-nums text-slate-600">{row.items ?? 0}</td>
                            <td className="px-4 py-3 text-sm font-medium tabular-nums">{formatCurrency(row.totalDue || 0)}</td>
                            <td className="px-4 py-3 text-sm font-semibold tabular-nums text-emerald-700">
                              {formatCurrency(row.paid || 0)}
                            </td>
                            <td className="px-4 py-3 text-sm font-semibold tabular-nums text-rose-700">
                              {formatCurrency(row.balance || 0)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 6: EXPORT CENTER & RECONCILIATION EXCEPTIONS */}
      {activeTab === "exports" && (
        <div className="space-y-5">
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Attendance Excel Builder */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-primary-600" />
                  <h2 className="text-sm font-bold text-slate-900">Attendance Register Workbook (.xlsx)</h2>
                </div>
                <p className="text-xs text-slate-500">Export official class & section attendance summaries for any date window.</p>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Select
                    label="Class"
                    value={expClassId}
                    onChange={(e) => {
                      setExpClassId(e.target.value);
                      setExpSectionId("");
                    }}
                  >
                    <option value="">Select class</option>
                    {(classesQuery.data?.data ?? []).map((c: any) => (
                      <option key={c._id} value={c._id}>
                        {c.displayName || c.name}
                      </option>
                    ))}
                  </Select>
                  <Select
                    label="Section"
                    value={expSectionId}
                    onChange={(e) => setExpSectionId(e.target.value)}
                    disabled={!expClassId}
                  >
                    <option value="">Select section</option>
                    {(sectionsQuery.data?.data ?? []).map((s: any) => (
                      <option key={s._id} value={s._id}>
                        {s.name}
                      </option>
                    ))}
                  </Select>
                  <Input
                    label="Start Date"
                    type="date"
                    value={expStartDate}
                    onChange={(e) => setExpStartDate(e.target.value)}
                  />
                  <Input
                    label="End Date"
                    type="date"
                    value={expEndDate}
                    onChange={(e) => setExpEndDate(e.target.value)}
                  />
                </div>
                <Button
                  size="sm"
                  className="w-full"
                  loading={exportingKey === "attendance"}
                  disabled={!expClassId || !expSectionId || !expStartDate || !expEndDate}
                  onClick={() =>
                    downloadExcelWorkbook(
                      "attendance",
                      {
                        classId: expClassId,
                        sectionId: expSectionId,
                        startDate: expStartDate,
                        endDate: expEndDate,
                      },
                      `attendance-${expStartDate}-to-${expEndDate}.xlsx`,
                    )
                  }
                >
                  <FileSpreadsheet className="mr-1.5 h-4 w-4" />
                  Download Attendance Workbook
                </Button>
              </CardContent>
            </Card>

            {/* Published Exam Results Excel Builder */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-primary-600" />
                  <h2 className="text-sm font-bold text-slate-900">Published Exam Results Workbook (.xlsx)</h2>
                </div>
                <p className="text-xs text-slate-500">Export full mark sheets, grades, and pass/fail outcomes for any published exam.</p>
              </CardHeader>
              <CardContent className="space-y-4">
                <Select
                  label="Published Exam"
                  value={expExamId}
                  onChange={(e) => setExpExamId(e.target.value)}
                >
                  <option value="">Select published exam...</option>
                  {(examsQuery.data?.data ?? []).map((exam: any) => (
                    <option key={exam._id} value={exam._id}>
                      {exam.name} — {exam.classId?.displayName || exam.classId?.name || "Class"}
                    </option>
                  ))}
                </Select>
                <Button
                  size="sm"
                  className="w-full"
                  loading={exportingKey === "results"}
                  disabled={!expExamId}
                  onClick={() =>
                    downloadExcelWorkbook("results", { examId: expExamId }, "exam-results-report.xlsx")
                  }
                >
                  <FileSpreadsheet className="mr-1.5 h-4 w-4" />
                  Download Results Workbook
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Reconciliation Exceptions Preview & Export */}
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <Scale className="h-4 w-4 text-amber-600" />
                  <h2 className="text-base font-bold text-slate-950">Payment Reconciliation Exceptions</h2>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Payments whose allocated total does not match the collected amount.
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                loading={exportingKey === "reconciliation-exceptions"}
                onClick={() => downloadExcelWorkbook("reconciliation-exceptions")}
              >
                <Download className="mr-1.5 h-4 w-4" />
                Export Exceptions Excel
              </Button>
            </CardHeader>
            <CardContent>
              {exceptionsQuery.isLoading ? (
                <LoadingState />
              ) : !exceptions.length ? (
                <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-800">
                  <CheckCircle2 className="h-5 w-5 shrink-0" />
                  <span>All payment allocations reconcile cleanly — zero exceptions detected.</span>
                </div>
              ) : (
                <div className="space-y-2">
                  {exceptions.map((ex: any) => (
                    <div
                      key={ex._id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/50 px-4 py-3 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                        <span className="font-bold text-slate-900">Receipt {ex.receiptNo || ex._id}</span>
                        <span className="text-slate-500">· {ex.mode || "payment"}</span>
                      </div>
                      <div className="flex items-center gap-3 font-semibold tabular-nums">
                        <span>Paid: {formatCurrency(ex.amount || 0)}</span>
                        <span>Allocated: {formatCurrency(ex.allocatedAmount || 0)}</span>
                        <Badge variant="danger">Diff {formatCurrency(ex.difference || 0)}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
