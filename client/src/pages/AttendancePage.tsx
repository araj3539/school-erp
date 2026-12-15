import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  History,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Upload,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Card, CardContent, CardFooter, CardHeader } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Modal } from "../components/ui/Modal";
import { SegmentedTabs } from "../components/motion/SegmentedTabs";
import { SpringNumber } from "../components/motion/SpringNumber";
import {
  ATTENDANCE_STATUS_OPTIONS,
  STATUS_META_MAP,
  buildAttendanceDraft,
  hasAttendanceDraftChanges,
  monthlyReportToCsv,
  shiftCalendarDate,
  summarizeAttendanceDraft,
  summarizeMonthlyReport,
  type AttendanceDraft,
  type AttendanceLifecycle,
  type AttendanceRecordItem,
  type AttendanceStatus,
  type MonthlyReportStudentRow,
} from "../components/attendance/attendanceHelpers";
import api, { getApiErrorMessage } from "../lib/api";
import { useAuth } from "../hooks";
import { useUIStore } from "../store/uiStore";
import { cn, formatDate, localCalendarDate } from "../utils";

interface AttendanceRegister {
  _id: string;
  date: string;
  classId: string | { _id: string; displayName?: string; name?: string };
  sectionId: string | { _id: string; name?: string };
  records: AttendanceRecordItem[];
  lifecycle?: AttendanceLifecycle;
  lockedAt?: string;
  corrections?: Array<{
    reason: string;
    requestedAt?: string;
    correctedAt?: string;
  }>;
  markedBy?: string | { _id: string; email?: string };
}

interface StudentRow {
  _id: string;
  admissionNo: string;
  firstName: string;
  lastName: string;
  classId?: { _id: string; displayName?: string };
  sectionId?: { _id: string; name?: string };
}

const MONTH_OPTIONS = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
];

function lifecycleBadge(lifecycle?: AttendanceLifecycle) {
  switch (lifecycle) {
    case "LOCKED":
      return { label: "Locked", variant: "info" as const };
    case "CORRECTION_REQUESTED":
      return { label: "Correction Requested", variant: "warning" as const };
    case "CORRECTED":
      return { label: "Corrected", variant: "success" as const };
    case "MARKED":
      return { label: "Marked", variant: "success" as const };
    default:
      return { label: "Not Marked", variant: "secondary" as const };
  }
}

export default function AttendancePage() {
  const queryClient = useQueryClient();
  const { user, hasPermission } = useAuth();
  const addToast = useUIStore((state) => state.addToast);

  const canWrite = hasPermission("attendance:write");
  const isManagement = user?.role === "principal" || user?.role === "super_admin";

  const today = useMemo(() => localCalendarDate(), []);
  const now = useMemo(() => new Date(), []);

  const [activeTab, setActiveTab] = useState("daily");
  const [selectedDate, setSelectedDate] = useState(today);
  const [selectedClass, setSelectedClass] = useState("");
  const [selectedSection, setSelectedSection] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | AttendanceStatus>("all");

  const [draft, setDraft] = useState<AttendanceDraft>({});
  const [baseline, setBaseline] = useState<AttendanceDraft>({});

  // Monthly report filters
  const [reportMonth, setReportMonth] = useState(now.getMonth() + 1);
  const [reportYear, setReportYear] = useState(now.getFullYear());
  const [lowAttendanceOnly, setLowAttendanceOnly] = useState(false);

  // Modals
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importErrors, setImportErrors] = useState<Array<{ row: number; message: string }>>([]);
  const [correctionModal, setCorrectionModal] = useState<"request" | "apply" | null>(null);
  const [correctionReason, setCorrectionReason] = useState("");
  const [exporting, setExporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const classesQuery = useQuery({
    queryKey: ["attendance", "classes"],
    queryFn: async () => (await api.get("/academics/classes?limit=100")).data,
  });

  const sectionsQuery = useQuery({
    queryKey: ["attendance", "sections", selectedClass],
    enabled: !!selectedClass,
    queryFn: async () => (await api.get(`/academics/sections?classId=${selectedClass}`)).data,
  });

  const studentsQuery = useQuery({
    queryKey: ["attendance", "students", selectedClass, selectedSection],
    enabled: !!selectedClass && !!selectedSection,
    queryFn: async () =>
      (await api.get(`/students?classId=${selectedClass}&sectionId=${selectedSection}&status=active&limit=200`)).data,
  });

  const existingQuery = useQuery({
    queryKey: ["attendance", "record", selectedDate, selectedClass, selectedSection],
    enabled: !!selectedDate && !!selectedClass && !!selectedSection,
    queryFn: async () => {
      const res = await api.get(
        `/attendance?date=${selectedDate}&classId=${selectedClass}&sectionId=${selectedSection}&limit=1`,
      );
      return (res.data?.data?.[0] ?? null) as AttendanceRegister | null;
    },
  });

  const monthlyQuery = useQuery({
    queryKey: ["attendance", "monthly", selectedClass, selectedSection, reportMonth, reportYear],
    enabled: activeTab === "monthly" && !!selectedClass && !!selectedSection,
    queryFn: async () =>
      (
        await api.get(
          `/attendance/report/monthly?classId=${selectedClass}&sectionId=${selectedSection}&month=${reportMonth}&year=${reportYear}`,
        )
      ).data,
  });

  const historyQuery = useQuery({
    queryKey: ["attendance", "history", selectedClass],
    enabled: activeTab === "history",
    queryFn: async () => {
      const params = new URLSearchParams({ limit: "25", sortBy: "date", sortOrder: "desc" });
      if (selectedClass) params.set("classId", selectedClass);
      return (await api.get(`/attendance?${params.toString()}`)).data;
    },
  });

  const classes = (classesQuery.data?.data ?? []) as Array<{ _id: string; displayName: string; name?: string }>;
  const sections = (sectionsQuery.data?.data ?? []) as Array<{ _id: string; name: string }>;
  const students = (studentsQuery.data?.data ?? []) as StudentRow[];
  const existingAttendance = existingQuery.data ?? null;
  const lifecycle = existingAttendance?.lifecycle;

  // Sync draft cleanly whenever date, class, section, students, or fetched register changes
  useEffect(() => {
    if (!selectedClass || !selectedSection) {
      setDraft({});
      setBaseline({});
      return;
    }
    if (studentsQuery.isLoading || existingQuery.isLoading) return;
    const next = buildAttendanceDraft(students, existingAttendance?.records);
    setDraft(next);
    setBaseline(next);
  }, [
    selectedDate,
    selectedClass,
    selectedSection,
    students,
    existingAttendance,
    studentsQuery.isLoading,
    existingQuery.isLoading,
  ]);

  const draftSummary = useMemo(() => summarizeAttendanceDraft(draft), [draft]);
  const isDirty = useMemo(() => hasAttendanceDraftChanges(draft, baseline), [draft, baseline]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return students.filter((student) => {
      const entry = draft[student._id];
      const matchesStatus = statusFilter === "all" || entry?.status === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      const fullName = `${student.firstName} ${student.lastName}`.toLowerCase();
      return (
        fullName.includes(q) ||
        student.admissionNo.toLowerCase().includes(q) ||
        (entry?.remark ?? "").toLowerCase().includes(q)
      );
    });
  }, [students, draft, studentSearch, statusFilter]);

  const monthlyRows = (monthlyQuery.data?.report ?? []) as MonthlyReportStudentRow[];
  const monthlySummary = useMemo(() => summarizeMonthlyReport(monthlyRows), [monthlyRows]);
  const visibleMonthlyRows = useMemo(
    () => (lowAttendanceOnly ? monthlySummary.rows.filter((row) => row.isLowAttendance) : monthlySummary.rows),
    [monthlySummary.rows, lowAttendanceOnly],
  );

  const historyRows = (historyQuery.data?.data ?? []) as AttendanceRegister[];

  const isLocked = lifecycle === "LOCKED";
  const isCorrectionPending = lifecycle === "CORRECTION_REQUESTED";
  const isMarkedByStaffReadOnly = Boolean(existingAttendance) && !isManagement;
  const canEditRows = canWrite && !isLocked && (!isMarkedByStaffReadOnly || (isCorrectionPending && isManagement));

  const invalidateAttendance = () => {
    void queryClient.invalidateQueries({ queryKey: ["attendance"] });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const records = students.map((student) => {
        const current = draft[student._id] ?? { status: "present" as AttendanceStatus, remark: "" };
        return {
          studentId: student._id,
          status: current.status,
          ...(current.remark.trim() ? { remark: current.remark.trim() } : {}),
        };
      });
      return (
        await api.post("/attendance", {
          classId: selectedClass,
          sectionId: selectedSection,
          date: selectedDate,
          records,
        })
      ).data;
    },
    onSuccess: (data) => {
      invalidateAttendance();
      addToast(
        data?.corrected ? "Attendance register updated and audited." : "Daily attendance saved successfully.",
        "success",
      );
    },
    onError: (error) => {
      addToast(getApiErrorMessage(error, "Unable to save attendance."), "error");
    },
  });

  const lockMutation = useMutation({
    mutationFn: async (attendanceId: string) => (await api.post(`/attendance/${attendanceId}/lock`)).data,
    onSuccess: () => {
      invalidateAttendance();
      addToast("Attendance register locked.", "success");
    },
    onError: (error) => {
      addToast(getApiErrorMessage(error, "Unable to lock attendance register."), "error");
    },
  });

  const requestCorrectionMutation = useMutation({
    mutationFn: async ({ attendanceId, reason }: { attendanceId: string; reason: string }) =>
      (await api.post(`/attendance/${attendanceId}/correction-request`, { reason })).data,
    onSuccess: () => {
      invalidateAttendance();
      setCorrectionModal(null);
      setCorrectionReason("");
      addToast("Correction request submitted for management approval.", "success");
    },
    onError: (error) => {
      addToast(getApiErrorMessage(error, "Unable to submit correction request."), "error");
    },
  });

  const applyCorrectionMutation = useMutation({
    mutationFn: async ({ attendanceId, reason }: { attendanceId: string; reason: string }) => {
      const records = students.map((student) => {
        const current = draft[student._id] ?? { status: "present" as AttendanceStatus, remark: "" };
        return {
          studentId: student._id,
          status: current.status,
          ...(current.remark.trim() ? { remark: current.remark.trim() } : {}),
        };
      });
      return (await api.post(`/attendance/${attendanceId}/correct`, { records, reason })).data;
    },
    onSuccess: () => {
      invalidateAttendance();
      setCorrectionModal(null);
      setCorrectionReason("");
      addToast("Approved correction applied and logged.", "success");
    },
    onError: (error) => {
      addToast(getApiErrorMessage(error, "Unable to apply attendance correction."), "error");
    },
  });

  const importMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      return (await api.post("/attendance/import", formData)).data;
    },
    onSuccess: (data) => {
      invalidateAttendance();
      setImportErrors([]);
      setImportFile(null);
      setImportOpen(false);
      addToast(`Imported ${data?.imported ?? 0} attendance register(s) successfully.`, "success");
    },
    onError: (error: any) => {
      const rowErrors = error?.response?.data?.errors;
      if (Array.isArray(rowErrors)) {
        setImportErrors(rowErrors);
      } else {
        setImportErrors([]);
      }
      addToast(getApiErrorMessage(error, "Attendance spreadsheet import failed."), "error");
    },
  });

  const handleBulkStatus = (status: AttendanceStatus) => {
    if (!canEditRows) return;
    setDraft((prev) => {
      const next: AttendanceDraft = {};
      for (const student of students) {
        const existing = prev[student._id] ?? { status: "present", remark: "" };
        next[student._id] = { ...existing, status };
      }
      return next;
    });
  };

  const handleExportDailyExcel = async () => {
    if (!selectedClass || !selectedSection || !selectedDate) {
      addToast("Select date, class, and section to export.", "info");
      return;
    }
    setExporting(true);
    try {
      const response = await api.get("/attendance/export", {
        params: { classId: selectedClass, sectionId: selectedSection, date: selectedDate },
        responseType: "blob",
      });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `attendance-${selectedDate}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
      addToast("Attendance sheet downloaded.", "success");
    } catch (error) {
      addToast(getApiErrorMessage(error, "Unable to export attendance spreadsheet."), "error");
    } finally {
      setExporting(false);
    }
  };

  const handleExportMonthlyCsv = () => {
    if (!visibleMonthlyRows.length) return;
    const csv = monthlyReportToCsv(visibleMonthlyRows, reportMonth, reportYear);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `attendance-monthly-${reportYear}-${String(reportMonth).padStart(2, "0")}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    addToast("Monthly attendance CSV downloaded.", "success");
  };

  const openRegisterFromHistory = (row: AttendanceRegister) => {
    const cId = typeof row.classId === "string" ? row.classId : row.classId?._id;
    const sId = typeof row.sectionId === "string" ? row.sectionId : row.sectionId?._id;
    const dateIso = String(row.date).slice(0, 10);
    setSelectedDate(dateIso);
    if (cId) setSelectedClass(cId);
    if (sId) setSelectedSection(sId);
    setActiveTab("daily");
  };

  const statusPill = lifecycleBadge(lifecycle);
  const yearChoices = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary-700">
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Academics · Attendance Control Center</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Attendance</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Run one-tap daily roll call, enforce register lock governance, import/export Excel sheets, and monitor
            monthly attendance health.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canWrite && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setImportErrors([]);
                setImportFile(null);
                setImportOpen(true);
              }}
            >
              <Upload className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Import Excel
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            loading={exporting}
            disabled={!selectedClass || !selectedSection}
            onClick={handleExportDailyExcel}
          >
            <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Export Sheet
          </Button>
          {activeTab === "daily" && canWrite && !isLocked && !isCorrectionPending && (
            <Button
              size="sm"
              loading={saveMutation.isPending}
              disabled={!selectedClass || !selectedSection || !students.length || isMarkedByStaffReadOnly}
              onClick={() => saveMutation.mutate()}
            >
              <Clock className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {existingAttendance ? "Update Register" : "Save Attendance"}
            </Button>
          )}
        </div>
      </header>

      {/* Navigation Tabs */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedTabs
          items={[
            { value: "daily", label: "Daily Roll Call" },
            { value: "monthly", label: "Monthly Matrix" },
            { value: "history", label: "Register Log" },
          ]}
          value={activeTab}
          onChange={setActiveTab}
          className="w-full sm:w-auto"
        />

        {selectedClass && selectedSection && activeTab === "daily" && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={statusPill.variant}>{statusPill.label}</Badge>
            {isDirty && <Badge variant="warning">Unsaved changes</Badge>}
            {existingAttendance?.corrections && existingAttendance.corrections.length > 0 && (
              <Badge variant="default">
                {existingAttendance.corrections.length} audit correction
                {existingAttendance.corrections.length > 1 ? "s" : ""}
              </Badge>
            )}
          </div>
        )}
      </div>

      {/* Shared Class/Section Selector Card (for Daily & Monthly) */}
      {activeTab !== "history" && (
        <Card>
          <CardContent className="p-4 sm:p-5">
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 lg:items-end">
              {activeTab === "daily" ? (
                <div className="space-y-1.5">
                  <span className="label mb-0">Register Date</span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label="Previous day"
                      onClick={() => setSelectedDate((prev) => shiftCalendarDate(prev, -1))}
                      className="px-2.5"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Input
                      aria-label="Date"
                      type="date"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="min-w-0 flex-1"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label="Next day"
                      onClick={() => setSelectedDate((prev) => shiftCalendarDate(prev, 1))}
                      className="px-2.5"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Select
                    label="Month"
                    value={String(reportMonth)}
                    onChange={(e) => setReportMonth(Number(e.target.value))}
                  >
                    {MONTH_OPTIONS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </Select>
                  <Select
                    label="Year"
                    value={String(reportYear)}
                    onChange={(e) => setReportYear(Number(e.target.value))}
                  >
                    {yearChoices.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <Select
                label="Class"
                value={selectedClass}
                onChange={(e) => {
                  setSelectedClass(e.target.value);
                  setSelectedSection("");
                }}
              >
                <option value="">Select Class</option>
                {classes.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.displayName || c.name}
                  </option>
                ))}
              </Select>

              <Select
                label="Section"
                value={selectedSection}
                onChange={(e) => setSelectedSection(e.target.value)}
                disabled={!selectedClass}
              >
                <option value="">Select Section</option>
                {sections.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </Select>

              <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                {activeTab === "daily" && selectedDate !== today && (
                  <Button type="button" variant="secondary" size="sm" onClick={() => setSelectedDate(today)}>
                    Jump to Today
                  </Button>
                )}
                {activeTab === "daily" && existingAttendance && isManagement && !isLocked && !isCorrectionPending && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={lockMutation.isPending}
                    onClick={() => lockMutation.mutate(existingAttendance._id)}
                  >
                    <Lock className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    Lock Register
                  </Button>
                )}
                {activeTab === "daily" && existingAttendance && isLocked && canWrite && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setCorrectionReason("");
                      setCorrectionModal("request");
                    }}
                  >
                    <ShieldAlert className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    Request Correction
                  </Button>
                )}
                {activeTab === "daily" && existingAttendance && isCorrectionPending && isManagement && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setCorrectionReason("");
                      setCorrectionModal("apply");
                    }}
                  >
                    <ShieldCheck className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    Approve & Apply Correction
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* TAB 1: DAILY ROLL CALL */}
      {activeTab === "daily" && (
        <>
          {selectedClass && selectedSection && (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Card>
                <CardContent className="flex items-start justify-between p-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Roster</p>
                    <p className="mt-1.5 text-2xl font-bold text-slate-950">
                      <SpringNumber value={draftSummary.total} />
                    </p>
                    <p className="mt-1 text-xs text-slate-500">Active students in section</p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                    <Users className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start justify-between p-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Present</p>
                    <p className="mt-1.5 text-2xl font-bold text-emerald-700">
                      <SpringNumber value={draftSummary.present} />
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {draftSummary.attendanceRate}% effective attendance
                    </p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <UserCheck className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start justify-between p-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-rose-700">Absent</p>
                    <p className="mt-1.5 text-2xl font-bold text-rose-700">
                      <SpringNumber value={draftSummary.absent} />
                    </p>
                    <p className="mt-1 text-xs text-slate-500">Notifications queued on save</p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                    <UserX className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex items-start justify-between p-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">Exceptions</p>
                    <p className="mt-1.5 text-2xl font-bold text-amber-700">
                      <SpringNumber value={draftSummary.late + draftSummary.halfDay + draftSummary.onLeave} />
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {draftSummary.late} late · {draftSummary.halfDay} half day · {draftSummary.onLeave} leave
                    </p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Governance Banner */}
          {existingAttendance && (isLocked || isCorrectionPending || isMarkedByStaffReadOnly) && (
            <div
              className={cn(
                "flex flex-col gap-2 rounded-2xl border px-4 py-3.5 text-sm sm:flex-row sm:items-center sm:justify-between",
                isLocked
                  ? "border-sky-200 bg-sky-50 text-sky-900"
                  : isCorrectionPending
                    ? "border-amber-200 bg-amber-50 text-amber-900"
                    : "border-slate-200 bg-slate-50 text-slate-700",
              )}
            >
              <div className="flex items-start gap-2.5">
                {isLocked ? (
                  <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <div>
                  {isLocked && (
                    <p>
                      <strong>This register is locked.</strong> Submit a correction request with a reason so school
                      management can review and unlock audited edits.
                    </p>
                  )}
                  {isCorrectionPending && (
                    <p>
                      <strong>Correction pending approval.</strong>{" "}
                      {isManagement
                        ? "Adjust the rows below and click Approve & Apply Correction to commit the audited update."
                        : "Waiting for a Principal or Super Admin to review and apply this correction."}
                    </p>
                  )}
                  {!isLocked && !isCorrectionPending && isMarkedByStaffReadOnly && (
                    <p>
                      Attendance for {selectedDate} has already been submitted. Only school management can modify an
                      existing register.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Main Roll Call Table Card */}
          <Card className="overflow-hidden">
            {selectedClass && selectedSection && students.length > 0 && (
              <CardHeader className="space-y-3 bg-slate-50/60">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="relative min-w-0 flex-1 sm:max-w-sm">
                    <Input
                      aria-label="Search students"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Filter by student name, admission no, or remark..."
                      leftIcon={<Search className="h-4 w-4" />}
                    />
                  </div>
                  {canEditRows && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={() => handleBulkStatus("present")}>
                        <CheckCircle2 className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
                        Mark All Present
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => handleBulkStatus("absent")}>
                        <UserX className="mr-1.5 h-3.5 w-3.5 text-rose-600" />
                        Mark All Absent
                      </Button>
                      {isDirty && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setDraft({ ...baseline })}
                        >
                          <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                          Reset
                        </Button>
                      )}
                    </div>
                  )}
                </div>

                {/* Status Filter Chips */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStatusFilter("all")}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-semibold transition",
                      statusFilter === "all"
                        ? "border-primary-600 bg-primary-600 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                    )}
                  >
                    All ({draftSummary.total})
                  </button>
                  {ATTENDANCE_STATUS_OPTIONS.map((opt) => {
                    const count =
                      opt.value === "present"
                        ? draftSummary.present
                        : opt.value === "absent"
                          ? draftSummary.absent
                          : opt.value === "late"
                            ? draftSummary.late
                            : opt.value === "half_day"
                              ? draftSummary.halfDay
                              : draftSummary.onLeave;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setStatusFilter(opt.value)}
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-semibold transition",
                          statusFilter === opt.value
                            ? opt.activeClass
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                        )}
                      >
                        {opt.label} ({count})
                      </button>
                    );
                  })}
                </div>
              </CardHeader>
            )}

            <CardContent className="p-0">
              {!selectedClass || !selectedSection ? (
                <div className="px-6 py-16 text-center">
                  <Users className="mx-auto h-12 w-12 text-slate-300" aria-hidden="true" />
                  <h3 className="mt-4 text-base font-bold text-slate-900">Select Class & Section</h3>
                  <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                    Choose a class and section above to load the daily attendance roll call for {selectedDate}.
                  </p>
                </div>
              ) : studentsQuery.isLoading || existingQuery.isLoading ? (
                <div className="space-y-3 p-6">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />
                  ))}
                </div>
              ) : students.length === 0 ? (
                <div className="px-6 py-16 text-center">
                  <Users className="mx-auto h-12 w-12 text-slate-300" aria-hidden="true" />
                  <h3 className="mt-4 text-base font-bold text-slate-900">No Active Students</h3>
                  <p className="mt-1 text-sm text-slate-500">
                    No active students are assigned to this class and section.
                  </p>
                </div>
              ) : filteredStudents.length === 0 ? (
                <div className="px-6 py-12 text-center text-sm text-slate-500">
                  No students match the current search or status filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="px-5 py-3.5">Student</th>
                        <th className="px-4 py-3.5">Attendance Status</th>
                        <th className="px-5 py-3.5">Remark</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredStudents.map((student) => {
                        const current = draft[student._id] ?? { status: "present" as AttendanceStatus, remark: "" };
                        return (
                          <tr key={student._id} className="transition-colors hover:bg-slate-50/80">
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-xs font-bold text-slate-700">
                                  {student.firstName?.charAt(0)}
                                  {student.lastName?.charAt(0)}
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold text-slate-900">
                                    {student.firstName} {student.lastName}
                                  </p>
                                  <p className="font-mono text-[11px] text-slate-500">{student.admissionNo}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Status for ${student.firstName}`}>
                                {ATTENDANCE_STATUS_OPTIONS.map((opt) => {
                                  const active = current.status === opt.value;
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      disabled={!canEditRows}
                                      aria-pressed={active}
                                      title={opt.label}
                                      onClick={() =>
                                        setDraft((prev) => ({
                                          ...prev,
                                          [student._id]: { ...current, status: opt.value },
                                        }))
                                      }
                                      className={cn(
                                        "inline-flex min-h-8 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition",
                                        active
                                          ? opt.activeClass
                                          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50",
                                        !canEditRows && "cursor-not-allowed opacity-70",
                                      )}
                                    >
                                      <span className="font-bold">{opt.short}</span>
                                      <span className="hidden xl:inline">{opt.label}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                            <td className="px-5 py-3.5">
                              <Input
                                aria-label={`Remark for ${student.firstName}`}
                                disabled={!canEditRows}
                                value={current.remark}
                                onChange={(e) =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    [student._id]: { ...current, remark: e.target.value },
                                  }))
                                }
                                placeholder="Optional note..."
                                className="h-9 text-xs"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>

            {selectedClass && selectedSection && students.length > 0 && (
              <CardFooter className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs font-medium text-slate-600">
                  Showing {filteredStudents.length} of {students.length} students · Register date{" "}
                  <strong className="text-slate-900">{selectedDate}</strong>
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {canWrite && !isLocked && !isCorrectionPending && !isMarkedByStaffReadOnly && (
                    <Button
                      loading={saveMutation.isPending}
                      onClick={() => saveMutation.mutate()}
                    >
                      {existingAttendance ? "Update Register" : "Save Attendance"}
                    </Button>
                  )}
                  {isCorrectionPending && isManagement && (
                    <Button
                      onClick={() => {
                        setCorrectionReason("");
                        setCorrectionModal("apply");
                      }}
                    >
                      Approve & Apply Correction
                    </Button>
                  )}
                </div>
              </CardFooter>
            )}
          </Card>
        </>
      )}

      {/* TAB 2: MONTHLY MATRIX */}
      {activeTab === "monthly" && (
        <div className="space-y-5">
          {!selectedClass || !selectedSection ? (
            <Card>
              <CardContent className="py-16 text-center">
                <FileSpreadsheet className="mx-auto h-12 w-12 text-slate-300" />
                <h3 className="mt-4 text-base font-bold text-slate-900">Select Class & Section for Monthly Matrix</h3>
                <p className="mt-1 text-sm text-slate-500">
                  Pick a class, section, and month above to inspect attendance streaks and flag students below 75%.
                </p>
              </CardContent>
            </Card>
          ) : monthlyQuery.isLoading ? (
            <Card>
              <CardContent className="space-y-3 p-6">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </CardContent>
            </Card>
          ) : monthlyQuery.isError ? (
            <Card>
              <CardContent className="py-12 text-center">
                <AlertTriangle className="mx-auto h-8 w-8 text-amber-500" />
                <p className="mt-3 text-sm font-semibold text-slate-900">
                  {getApiErrorMessage(monthlyQuery.error, "Unable to load monthly attendance report.")}
                </p>
                <Button className="mt-4" size="sm" variant="outline" onClick={() => monthlyQuery.refetch()}>
                  <RefreshCw className="mr-1.5 h-4 w-4" />
                  Retry
                </Button>
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <Card>
                  <CardContent className="p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Class Average</p>
                    <p className="mt-1.5 text-2xl font-bold text-slate-950">
                      <SpringNumber value={monthlySummary.averageRate} formatter={(v) => `${Math.round(v)}%`} />
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {monthlyQuery.data?.academicYear || "Current academic year"}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Sessions Recorded</p>
                    <p className="mt-1.5 text-2xl font-bold text-slate-950">
                      <SpringNumber value={monthlySummary.sessionCount} />
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {MONTH_OPTIONS.find((m) => m.value === reportMonth)?.label} {reportYear}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-rose-700">Below 75% Alert</p>
                    <p className="mt-1.5 text-2xl font-bold text-rose-700">
                      <SpringNumber value={monthlySummary.lowAttendanceCount} />
                    </p>
                    <p className="mt-1 text-xs text-slate-500">Students requiring attendance follow-up</p>
                  </CardContent>
                </Card>
              </div>

              <Card className="overflow-hidden">
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-950">Student Attendance Matrix</h2>
                    <p className="text-xs text-slate-500">
                      Color-coded session sequence with cumulative monthly attendance rate.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={lowAttendanceOnly ? "danger" : "outline"}
                      onClick={() => setLowAttendanceOnly((v) => !v)}
                    >
                      <AlertTriangle className="mr-1.5 h-3.5 w-3.5" />
                      {lowAttendanceOnly ? "Showing Below 75%" : `Below 75% (${monthlySummary.lowAttendanceCount})`}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!visibleMonthlyRows.length}
                      onClick={handleExportMonthlyCsv}
                    >
                      <Download className="mr-1.5 h-3.5 w-3.5" />
                      Export CSV
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {!visibleMonthlyRows.length ? (
                    <div className="px-6 py-14 text-center text-sm text-slate-500">
                      {lowAttendanceOnly
                        ? "No students are below the 75% attendance threshold for this month."
                        : "No attendance sessions recorded for this month yet."}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[720px] text-left">
                        <thead>
                          <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            <th className="px-5 py-3">Student</th>
                            <th className="px-4 py-3">P / A / L / HD</th>
                            <th className="px-4 py-3">Rate</th>
                            <th className="px-5 py-3">Session Strip</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {visibleMonthlyRows.map((row) => (
                            <tr key={row.studentId} className="hover:bg-slate-50/70">
                              <td className="px-5 py-3.5">
                                <p className="text-sm font-semibold text-slate-900">{row.name}</p>
                                <p className="font-mono text-[11px] text-slate-500">{row.admissionNo}</p>
                              </td>
                              <td className="whitespace-nowrap px-4 py-3.5 text-xs font-semibold tabular-nums">
                                <span className="text-emerald-700">{row.counts.present}P</span>
                                <span className="mx-1 text-slate-300">·</span>
                                <span className="text-rose-700">{row.counts.absent}A</span>
                                <span className="mx-1 text-slate-300">·</span>
                                <span className="text-amber-700">{row.counts.late}L</span>
                                <span className="mx-1 text-slate-300">·</span>
                                <span className="text-sky-700">{row.counts.halfDay}HD</span>
                              </td>
                              <td className="px-4 py-3.5">
                                <div className="w-32">
                                  <div className="flex items-center justify-between text-xs font-bold">
                                    <span className={row.isLowAttendance ? "text-rose-700" : "text-slate-800"}>
                                      {row.rate}%
                                    </span>
                                    {row.isLowAttendance && <Badge variant="danger">Low</Badge>}
                                  </div>
                                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                                    <div
                                      className={cn(
                                        "h-full rounded-full transition-all",
                                        row.isLowAttendance ? "bg-rose-500" : "bg-emerald-500",
                                      )}
                                      style={{ width: `${Math.min(100, row.rate)}%` }}
                                    />
                                  </div>
                                </div>
                              </td>
                              <td className="px-5 py-3.5">
                                <div className="flex flex-wrap gap-1">
                                  {row.attendance.length === 0 ? (
                                    <span className="text-xs text-slate-400">No entries</span>
                                  ) : (
                                    row.attendance.map((status, idx) => {
                                      const meta = status ? STATUS_META_MAP[status] : null;
                                      return (
                                        <span
                                          key={idx}
                                          title={`Session ${idx + 1}: ${meta?.label ?? "Not recorded"}`}
                                          className={cn(
                                            "inline-flex h-6 min-w-6 items-center justify-center rounded-md border px-1 text-[10px] font-bold",
                                            meta
                                              ? meta.cellClass
                                              : "border-slate-200 bg-slate-50 text-slate-400",
                                          )}
                                        >
                                          {meta?.short ?? "·"}
                                        </span>
                                      );
                                    })
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      )}

      {/* TAB 3: RECENT REGISTERS LOG */}
      {activeTab === "history" && (
        <Card className="overflow-hidden">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-primary-600" />
                <h2 className="text-base font-bold text-slate-950">Recent Attendance Registers</h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Inspect submitted registers across classes and jump directly into any date to review or lock.
              </p>
            </div>
            <div className="w-full sm:w-56">
              <Select
                aria-label="Filter history by class"
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
              >
                <option value="">All Classes</option>
                {classes.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.displayName || c.name}
                  </option>
                ))}
              </Select>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {historyQuery.isLoading ? (
              <div className="space-y-3 p-6">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : !historyRows.length ? (
              <div className="px-6 py-14 text-center text-sm text-slate-500">
                No attendance registers recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-5 py-3">Date</th>
                      <th className="px-4 py-3">Class & Section</th>
                      <th className="px-4 py-3">Present / Total</th>
                      <th className="px-4 py-3">Rate</th>
                      <th className="px-4 py-3">Lifecycle</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {historyRows.map((row) => {
                      const total = row.records?.length ?? 0;
                      const present =
                        row.records?.filter((r) => r.status === "present" || r.status === "late").length ?? 0;
                      const rate = total ? Math.round((present / total) * 100) : 0;
                      const clsName =
                        typeof row.classId === "object"
                          ? row.classId?.displayName || row.classId?.name || "Class"
                          : "Class";
                      const secName = typeof row.sectionId === "object" ? row.sectionId?.name || "" : "";
                      const pill = lifecycleBadge(row.lifecycle ?? "MARKED");
                      return (
                        <tr key={row._id} className="hover:bg-slate-50/70">
                          <td className="whitespace-nowrap px-5 py-3.5 text-sm font-semibold text-slate-900">
                            {formatDate(row.date)}
                          </td>
                          <td className="px-4 py-3.5 text-sm text-slate-700">
                            {clsName}
                            {secName ? ` · Section ${secName}` : ""}
                          </td>
                          <td className="px-4 py-3.5 text-sm font-medium tabular-nums text-slate-700">
                            <span className="text-emerald-700">{present}</span> / {total}
                          </td>
                          <td className="px-4 py-3.5 text-sm font-bold tabular-nums text-slate-900">{rate}%</td>
                          <td className="px-4 py-3.5">
                            <Badge variant={pill.variant}>{pill.label}</Badge>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openRegisterFromHistory(row)}
                            >
                              Open
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Modal: Correction Request / Apply Correction */}
      <Modal
        isOpen={correctionModal !== null}
        onClose={() => setCorrectionModal(null)}
        title={
          correctionModal === "request"
            ? "Request Attendance Correction"
            : "Approve & Apply Attendance Correction"
        }
        size="md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            {correctionModal === "request"
              ? "Provide a clear reason for modifying this locked register. School management will review and apply the updated statuses."
              : "This commits your current roll-call draft for this register and records an immutable audit trail entry."}
          </p>
          <div>
            <label className="label" htmlFor="attendance-correction-reason">
              Audit Reason (min 3 characters)
            </label>
            <textarea
              id="attendance-correction-reason"
              rows={3}
              value={correctionReason}
              onChange={(e) => setCorrectionReason(e.target.value)}
              placeholder="e.g. Student arrived with medical slip after morning roll call"
              className="input h-auto py-2.5"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setCorrectionModal(null)}>
              Cancel
            </Button>
            <Button
              loading={requestCorrectionMutation.isPending || applyCorrectionMutation.isPending}
              disabled={correctionReason.trim().length < 3 || !existingAttendance}
              onClick={() => {
                if (!existingAttendance) return;
                if (correctionModal === "request") {
                  requestCorrectionMutation.mutate({
                    attendanceId: existingAttendance._id,
                    reason: correctionReason.trim(),
                  });
                } else {
                  applyCorrectionMutation.mutate({
                    attendanceId: existingAttendance._id,
                    reason: correctionReason.trim(),
                  });
                }
              }}
            >
              {correctionModal === "request" ? "Submit Request" : "Commit Correction"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal: Excel Import */}
      <Modal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Attendance Spreadsheet (.xlsx)"
        size="lg"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-5 text-slate-600">
            <p className="font-semibold text-slate-900">Expected Columns</p>
            <p className="mt-1">
              <code>date</code> (YYYY-MM-DD), <code>classId</code>, <code>sectionId</code>,{" "}
              <code>admissionNo</code>, <code>status</code> (present / absent / late / half_day / on_leave),{" "}
              <code>remark</code> (optional). Tip: use <strong>Export Sheet</strong> first to download a pre-filled
              template with valid IDs.
            </p>
          </div>

          <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-white px-6 py-8 text-center">
            <FileSpreadsheet className="h-9 w-9 text-primary-600" />
            <p className="mt-2 text-sm font-semibold text-slate-900">
              {importFile ? importFile.name : "Choose an Excel file to upload"}
            </p>
            <p className="mt-1 text-xs text-slate-500">Supports .xlsx spreadsheets up to 31 class/section/date entries</p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls"
              className="sr-only"
              onChange={(e) => {
                setImportFile(e.target.files?.[0] ?? null);
                setImportErrors([]);
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => fileInputRef.current?.click()}
            >
              Browse File
            </Button>
          </div>

          {importErrors.length > 0 && (
            <div className="max-h-48 overflow-y-auto rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
              <p className="font-bold">Validation Errors ({importErrors.length})</p>
              <ul className="mt-2 space-y-1">
                {importErrors.map((err, i) => (
                  <li key={i}>
                    Row {err.row}: {err.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={importMutation.isPending}
              disabled={!importFile}
              onClick={() => importFile && importMutation.mutate(importFile)}
            >
              <Upload className="mr-1.5 h-4 w-4" />
              Import Spreadsheet
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
