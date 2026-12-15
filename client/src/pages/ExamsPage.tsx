import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Download,
  Edit3,
  FileText,
  GraduationCap,
  Layers,
  Plus,
  Save,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trophy,
  Users,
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
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Card, CardContent, CardFooter, CardHeader } from "../components/ui/Card";
import { Modal } from "../components/ui/Modal";
import { Badge } from "../components/ui/Badge";
import { SegmentedTabs } from "../components/motion/SegmentedTabs";
import { SpringNumber } from "../components/motion/SpringNumber";
import { SeatingPlanner } from "../components/workspace/SeatingPlanner";
import {
  DEFAULT_GRADE_RULES,
  computeExamAnalytics,
  evaluateStudentMarks,
  examResultsToCsv,
  getSubjectCode,
  getSubjectId,
  getSubjectName,
  type ExamResultLike,
  type ExamSubjectRef,
  type RankedExamResult,
  type StudentMarksMap,
} from "../components/exams/examHelpers";
import api, { getApiErrorMessage } from "../lib/api";
import { useAuth } from "../hooks";
import { useUIStore } from "../store/uiStore";
import { cn, toDateInputValue } from "../utils";

type SubjectSelection = Record<string, { maxMarks: number; passMarks: number }>;

interface ExamRecord {
  _id: string;
  name: string;
  examType?: string;
  academicYearId: string | { _id: string; name?: string };
  classId: string | { _id: string; displayName?: string; name?: string };
  startDate: string;
  endDate: string;
  status: "draft" | "published";
  subjects: ExamSubjectRef[];
  gradeRules?: typeof DEFAULT_GRADE_RULES;
}

function refId(val: string | { _id: string } | undefined | null): string {
  if (!val) return "";
  return typeof val === "string" ? val : String(val._id ?? "");
}

function refLabel(val: string | { displayName?: string; name?: string } | undefined | null, fallback = "—"): string {
  if (!val) return fallback;
  if (typeof val === "string") return val;
  return val.displayName || val.name || fallback;
}

export default function ExamsPage() {
  const queryClient = useQueryClient();
  const { user, hasPermission } = useAuth();
  const addToast = useUIStore((state) => state.addToast);

  const canWriteExams = hasPermission("exams:write");
  const canPublishExams = hasPermission("exams:publish");
  const canWriteMarks = hasPermission("marks:write");
  const canCorrectMarks =
    hasPermission("marks:correct") && (user?.role === "principal" || user?.role === "super_admin");

  const [view, setView] = useState("manage");

  // Register filters
  const [classId, setClassId] = useState("");
  const [academicYearId, setAcademicYearId] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "draft" | "published">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDraftIds, setSelectedDraftIds] = useState<string[]>([]);

  // Active exam for Gradebook & Results tabs
  const [activeExamId, setActiveExamId] = useState("");
  const [gradebookSearch, setGradebookSearch] = useState("");
  const [resultSearch, setResultSearch] = useState("");
  const [gradebookMatrix, setGradebookMatrix] = useState<Record<string, StudentMarksMap>>({});
  const [dirtyStudentIds, setDirtyStudentIds] = useState<Set<string>>(new Set());
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);
  const [savingAll, setSavingAll] = useState(false);

  // Create / Edit exam modal
  const [examModalOpen, setExamModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<ExamRecord | null>(null);
  const [formName, setFormName] = useState("");
  const [formExamType, setFormExamType] = useState("Term");
  const [formClassId, setFormClassId] = useState("");
  const [formYearId, setFormYearId] = useState("");
  const [formStartDate, setFormStartDate] = useState("");
  const [formEndDate, setFormEndDate] = useState("");
  const [selectedSubjects, setSelectedSubjects] = useState<SubjectSelection>({});

  // Publish / Bulk Publish modal
  const [publishModalMode, setPublishModalMode] = useState<"single" | "bulk" | null>(null);
  const [publishTargetExam, setPublishTargetExam] = useState<ExamRecord | null>(null);
  const [publishTemplateId, setPublishTemplateId] = useState("");

  // Correction modal
  const [correctionTarget, setCorrectionTarget] = useState<{
    studentId: string;
    studentName: string;
    subjectId: string;
    subjectName: string;
    maxMarks: number;
    currentValue: number;
    currentAbsent: boolean;
  } | null>(null);
  const [correctionValue, setCorrectionValue] = useState("0");
  const [correctionAbsent, setCorrectionAbsent] = useState(false);
  const [correctionReason, setCorrectionReason] = useState("");

  // Result inspection modal & PDF download state
  const [inspectResult, setInspectResult] = useState<RankedExamResult | null>(null);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);

  // Queries
  const classesQuery = useQuery({
    queryKey: ["classes", "exam"],
    queryFn: async () => (await api.get("/academics/classes?limit=100")).data,
  });

  const yearsQuery = useQuery({
    queryKey: ["academicYears", "exam"],
    queryFn: async () => (await api.get("/academic-years")).data,
  });

  const formSubjectsQuery = useQuery({
    queryKey: ["subjects", "exam-form", formClassId],
    enabled: !!formClassId && examModalOpen,
    queryFn: async () => (await api.get(`/academics/subjects?classId=${formClassId}`)).data,
  });

  const examsQuery = useQuery({
    queryKey: ["exams", classId, academicYearId],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: "100" });
      if (classId) params.set("classId", classId);
      if (academicYearId) params.set("academicYearId", academicYearId);
      return (await api.get(`/exams?${params.toString()}`)).data;
    },
  });

  const templatesQuery = useQuery({
    queryKey: ["result-templates", "publish"],
    queryFn: async () => (await api.get("/result-templates?limit=100&isActive=true")).data,
  });

  const classes = (classesQuery.data?.data ?? []) as Array<{ _id: string; displayName?: string; name?: string }>;
  const years = (yearsQuery.data?.data ?? []) as Array<{ _id: string; name: string; isCurrent?: boolean }>;
  const formSubjects = (formSubjectsQuery.data?.data ?? []) as Array<{ _id: string; name: string; code?: string }>;
  const exams = (examsQuery.data?.data ?? []) as ExamRecord[];
  const templates = (templatesQuery.data?.data ?? []) as Array<{ _id: string; name: string; type: string; isDefault?: boolean }>;

  const activeExam = useMemo(
    () => exams.find((exam) => exam._id === activeExamId) ?? null,
    [exams, activeExamId],
  );
  const activeExamClassId = activeExam ? refId(activeExam.classId) : classId;

  const studentsQuery = useQuery({
    queryKey: ["students", "exam-roster", activeExamClassId],
    enabled: !!activeExamClassId,
    queryFn: async () => (await api.get(`/students?classId=${activeExamClassId}&status=active&limit=100`)).data,
  });

  const examResultsQuery = useQuery({
    queryKey: ["results", "by-exam", activeExamId],
    enabled: !!activeExamId && (view === "gradebook" || view === "lookup"),
    queryFn: async () => (await api.get(`/exams/results/list?examId=${activeExamId}&limit=100`)).data,
  });

  const students = (studentsQuery.data?.data ?? []) as Array<{
    _id: string;
    firstName: string;
    lastName: string;
    admissionNo: string;
  }>;
  const examResults = (examResultsQuery.data?.data ?? []) as ExamResultLike[];

  // Auto-select a sensible exam when entering gradebook or lookup without one chosen
  useEffect(() => {
    if (activeExamId && exams.some((e) => e._id === activeExamId)) return;
    if (!exams.length) return;
    if (view === "lookup") {
      const firstPublished = exams.find((e) => e.status === "published") ?? exams[0];
      setActiveExamId(firstPublished._id);
    } else if (view === "gradebook") {
      const firstDraft = exams.find((e) => e.status === "draft") ?? exams[0];
      setActiveExamId(firstDraft._id);
    }
  }, [view, exams, activeExamId]);

  // Hydrate gradebook matrix when exam, students, or fetched results change
  useEffect(() => {
    if (!activeExam || view !== "gradebook") return;
    if (studentsQuery.isLoading || examResultsQuery.isLoading) return;

    const resultByStudent = new Map<string, ExamResultLike>();
    for (const r of examResults) {
      resultByStudent.set(refId(r.studentId), r);
    }

    const nextMatrix: Record<string, StudentMarksMap> = {};
    for (const student of students) {
      const existing = resultByStudent.get(student._id);
      const rowMap: StudentMarksMap = {};
      for (const subject of activeExam.subjects ?? []) {
        const subId = getSubjectId(subject);
        const existingMark = existing?.marks?.find((m) => getSubjectId(m) === subId);
        rowMap[subId] = existingMark
          ? { value: existingMark.absent ? "0" : String(existingMark.value), absent: Boolean(existingMark.absent) }
          : { value: "", absent: false };
      }
      nextMatrix[student._id] = rowMap;
    }

    setGradebookMatrix(nextMatrix);
    setDirtyStudentIds(new Set());
  }, [activeExam, students, examResults, view, studentsQuery.isLoading, examResultsQuery.isLoading]);

  // Filtered exams in Register
  const filteredExams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exams.filter((exam) => {
      if (statusFilter !== "all" && exam.status !== statusFilter) return false;
      if (!q) return true;
      return (
        exam.name.toLowerCase().includes(q) ||
        (exam.examType ?? "").toLowerCase().includes(q) ||
        refLabel(exam.classId, "").toLowerCase().includes(q)
      );
    });
  }, [exams, statusFilter, searchQuery]);

  const draftExams = useMemo(() => exams.filter((e) => e.status === "draft"), [exams]);
  const publishedExams = useMemo(() => exams.filter((e) => e.status === "published"), [exams]);
  const totalSubjects = useMemo(
    () => new Set(exams.flatMap((e) => e.subjects ?? []).map((s) => getSubjectId(s))).size,
    [exams],
  );

  // Analytics for Results tab
  const analytics = useMemo(
    () => computeExamAnalytics(examResults, activeExam?.subjects ?? []),
    [examResults, activeExam],
  );

  const filteredRankedResults = useMemo(() => {
    const q = resultSearch.trim().toLowerCase();
    if (!q) return analytics.rankedResults;
    return analytics.rankedResults.filter(
      (r) => r.studentName.toLowerCase().includes(q) || r.admissionNo.toLowerCase().includes(q),
    );
  }, [analytics.rankedResults, resultSearch]);

  const filteredGradebookStudents = useMemo(() => {
    const q = gradebookSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        `${s.firstName} ${s.lastName}`.toLowerCase().includes(q) ||
        s.admissionNo.toLowerCase().includes(q),
    );
  }, [students, gradebookSearch]);

  // Mutations
  const saveExamMutation = useMutation({
    mutationFn: async () => {
      const examSubjects = Object.entries(selectedSubjects).map(([subjectId, cfg]) => ({
        subjectId,
        maxMarks: Number(cfg.maxMarks),
        passMarks: Number(cfg.passMarks),
      }));
      if (editingExam) {
        return (
          await api.patch(`/exams/${editingExam._id}`, {
            name: formName.trim(),
            examType: formExamType.trim(),
            startDate: formStartDate,
            endDate: formEndDate,
            ...(examSubjects.length ? { subjects: examSubjects } : {}),
          })
        ).data;
      }
      return (
        await api.post("/exams", {
          name: formName.trim(),
          examType: formExamType.trim(),
          academicYearId: formYearId,
          classId: formClassId,
          startDate: formStartDate,
          endDate: formEndDate,
          subjects: examSubjects,
          gradeRules: DEFAULT_GRADE_RULES,
        })
      ).data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["exams"] });
      setExamModalOpen(false);
      setEditingExam(null);
      addToast(editingExam ? "Exam updated successfully." : "Draft exam created.", "success");
    },
    onError: (error) => {
      addToast(getApiErrorMessage(error, "Unable to save exam."), "error");
    },
  });

  const publishSingleMutation = useMutation({
    mutationFn: async () => {
      if (!publishTargetExam) throw new Error("No exam selected");
      return (
        await api.post(`/exams/${publishTargetExam._id}/publish`, {
          templateId: publishTemplateId || undefined,
        })
      ).data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["exams"] });
      void queryClient.invalidateQueries({ queryKey: ["results"] });
      setPublishModalMode(null);
      setPublishTargetExam(null);
      addToast("Exam published and result notifications queued.", "success");
    },
    onError: (error) => {
      addToast(getApiErrorMessage(error, "Unable to publish exam."), "error");
    },
  });

  const bulkPublishMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post("/exams/bulk-publish", {
          examIds: selectedDraftIds,
          templateId: publishTemplateId || undefined,
        })
      ).data,
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ["exams"] });
      void queryClient.invalidateQueries({ queryKey: ["results"] });
      setPublishModalMode(null);
      setSelectedDraftIds([]);
      const published = data?.published ?? 0;
      const total = data?.total ?? 0;
      addToast(`Published ${published} of ${total} exam(s). Skipped drafts have no entered marks yet.`, "success");
    },
    onError: (error) => {
      addToast(getApiErrorMessage(error, "Bulk publish failed."), "error");
    },
  });

  const correctResultMutation = useMutation({
    mutationFn: async () => {
      if (!activeExam || !correctionTarget) throw new Error("Missing correction target");
      return (
        await api.patch(`/exams/${activeExam._id}/results/correct`, {
          studentId: correctionTarget.studentId,
          subjectId: correctionTarget.subjectId,
          value: correctionAbsent ? 0 : Number(correctionValue),
          absent: correctionAbsent,
          reason: correctionReason.trim(),
        })
      ).data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["results"] });
      setCorrectionTarget(null);
      setCorrectionReason("");
      addToast("Audited mark correction applied and percentage recalculated.", "success");
    },
    onError: (error) => {
      addToast(getApiErrorMessage(error, "Unable to apply mark correction."), "error");
    },
  });

  const openCreateModal = () => {
    setEditingExam(null);
    setFormName("");
    setFormExamType("Term");
    setFormClassId(classId || "");
    setFormYearId(years.find((y) => y.isCurrent)?._id || academicYearId || "");
    setFormStartDate("");
    setFormEndDate("");
    setSelectedSubjects({});
    setExamModalOpen(true);
  };

  const openEditModal = (exam: ExamRecord) => {
    setEditingExam(exam);
    setFormName(exam.name);
    setFormExamType(exam.examType || "Term");
    setFormClassId(refId(exam.classId));
    setFormYearId(refId(exam.academicYearId));
    setFormStartDate(toDateInputValue(exam.startDate));
    setFormEndDate(toDateInputValue(exam.endDate));
    const map: SubjectSelection = {};
    for (const s of exam.subjects ?? []) {
      map[getSubjectId(s)] = { maxMarks: s.maxMarks, passMarks: s.passMarks };
    }
    setSelectedSubjects(map);
    setExamModalOpen(true);
  };

  const updateCell = (studentId: string, subjectId: string, patch: Partial<{ value: string; absent: boolean }>) => {
    setGradebookMatrix((prev) => {
      const row = prev[studentId] ?? {};
      const cell = row[subjectId] ?? { value: "", absent: false };
      const nextCell = { ...cell, ...patch };
      if (nextCell.absent) nextCell.value = "0";
      return {
        ...prev,
        [studentId]: { ...row, [subjectId]: nextCell },
      };
    });
    setDirtyStudentIds((prev) => new Set(prev).add(studentId));
  };

  const saveStudentRow = async (studentId: string) => {
    if (!activeExam) return;
    const rowMap = gradebookMatrix[studentId] ?? {};
    const evaluation = evaluateStudentMarks(activeExam.subjects, rowMap, activeExam.gradeRules);
    if (!evaluation.complete) {
      addToast(
        evaluation.errors[0] || "Enter marks (or mark AB) for every exam subject before saving.",
        "error",
      );
      return;
    }

    setSavingStudentId(studentId);
    try {
      const marks = activeExam.subjects.map((subject) => {
        const subId = getSubjectId(subject);
        const cell = rowMap[subId] ?? { value: "0", absent: false };
        return {
          subjectId: subId,
          value: cell.absent ? 0 : Number(cell.value),
          absent: cell.absent,
        };
      });
      await api.put(`/exams/${activeExam._id}/results`, { studentId, marks });
      setDirtyStudentIds((prev) => {
        const next = new Set(prev);
        next.delete(studentId);
        return next;
      });
      void queryClient.invalidateQueries({ queryKey: ["results", "by-exam", activeExam._id] });
      addToast("Student marks saved.", "success");
    } catch (error) {
      addToast(getApiErrorMessage(error, "Unable to save student marks."), "error");
    } finally {
      setSavingStudentId(null);
    }
  };

  const saveAllModifiedRows = async () => {
    if (!activeExam || dirtyStudentIds.size === 0) return;
    const targets = Array.from(dirtyStudentIds);
    setSavingAll(true);
    let savedCount = 0;
    let failedCount = 0;
    const stillDirty = new Set(dirtyStudentIds);

    for (const studentId of targets) {
      const rowMap = gradebookMatrix[studentId] ?? {};
      const evaluation = evaluateStudentMarks(activeExam.subjects, rowMap, activeExam.gradeRules);
      if (!evaluation.complete) {
        failedCount += 1;
        continue;
      }
      try {
        const marks = activeExam.subjects.map((subject) => {
          const subId = getSubjectId(subject);
          const cell = rowMap[subId] ?? { value: "0", absent: false };
          return {
            subjectId: subId,
            value: cell.absent ? 0 : Number(cell.value),
            absent: cell.absent,
          };
        });
        await api.put(`/exams/${activeExam._id}/results`, { studentId, marks });
        stillDirty.delete(studentId);
        savedCount += 1;
      } catch {
        failedCount += 1;
      }
    }

    setDirtyStudentIds(stillDirty);
    setSavingAll(false);
    void queryClient.invalidateQueries({ queryKey: ["results", "by-exam", activeExam._id] });
    if (failedCount === 0) {
      addToast(`Saved marks for ${savedCount} student(s).`, "success");
    } else {
      addToast(
        `Saved ${savedCount} row(s); ${failedCount} row(s) were incomplete or failed validation.`,
        "info",
      );
    }
  };

  const downloadPdfReportCard = async (resultRow: RankedExamResult) => {
    setDownloadingPdfId(resultRow._id);
    try {
      const response = await api.get(`/exams/results/${resultRow._id}/report-card`, {
        responseType: "blob",
      });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      const safeName = resultRow.studentName.replace(/[^a-zA-Z0-9_-]+/g, "-").toLowerCase();
      link.download = `report-card-${safeName}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
      addToast(`Report card downloaded for ${resultRow.studentName}.`, "success");
    } catch (error) {
      addToast(getApiErrorMessage(error, "Unable to download report card PDF."), "error");
    } finally {
      setDownloadingPdfId(null);
    }
  };

  const exportMeritCsv = () => {
    if (!activeExam || !analytics.rankedResults.length) return;
    const csv = examResultsToCsv(activeExam.name, analytics.rankedResults, activeExam.subjects ?? []);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${activeExam.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-merit-list.csv`;
    link.click();
    URL.revokeObjectURL(url);
    addToast("Merit list CSV exported.", "success");
  };

  const toggleDraftSelection = (id: string) => {
    setSelectedDraftIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const formDisabled =
    saveExamMutation.isPending ||
    !formName.trim() ||
    !formExamType.trim() ||
    !formClassId ||
    !formYearId ||
    !formStartDate ||
    !formEndDate ||
    Object.keys(selectedSubjects).length === 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary-700">
            <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Academics · Assessment Control Studio</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Exams & results</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Configure assessments, enter marks in a live class gradebook, publish report cards in bulk, and analyze
            subject-wise performance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canPublishExams && selectedDraftIds.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setPublishTemplateId("");
                setPublishModalMode("bulk");
              }}
            >
              <Send className="mr-1.5 h-4 w-4" />
              Bulk Publish ({selectedDraftIds.length})
            </Button>
          )}
          {canWriteExams && (
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="mr-1.5 h-4 w-4" />
              Create exam
            </Button>
          )}
        </div>
      </header>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total exams", value: exams.length, note: "Across selected filters", icon: ClipboardList, tone: "bg-slate-100 text-slate-700" },
          { label: "Drafts", value: draftExams.length, note: "Open for marks entry", icon: CalendarDays, tone: "bg-amber-50 text-amber-700" },
          { label: "Published", value: publishedExams.length, note: "Report cards live", icon: CheckCircle2, tone: "bg-emerald-50 text-emerald-700" },
          { label: "Subjects covered", value: totalSubjects, note: "Unique exam subjects", icon: BookOpen, tone: "bg-primary-50 text-primary-700" },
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

      {/* Studio Tabs */}
      <SegmentedTabs
        items={[
          { value: "manage", label: "Exam register" },
          { value: "gradebook", label: "Class gradebook" },
          { value: "lookup", label: "Results & analytics" },
          { value: "seating", label: "Seating planner" },
        ]}
        value={view}
        onChange={setView}
        className="w-full sm:w-auto"
      />

      {/* TAB 1: EXAM REGISTER */}
      {view === "manage" && (
        <Card className="overflow-hidden">
          <CardHeader className="space-y-4">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-950">Assessment Register</h2>
                <p className="text-xs text-slate-500">
                  Select multiple drafts for bulk publishing, or jump directly into any exam's gradebook or analytics.
                </p>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <Input
                  aria-label="Search exams"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search exam..."
                  leftIcon={<Search className="h-4 w-4" />}
                />
                <Select
                  aria-label="Filter by class"
                  value={classId}
                  onChange={(e) => setClassId(e.target.value)}
                >
                  <option value="">All classes</option>
                  {classes.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.displayName || c.name}
                    </option>
                  ))}
                </Select>
                <Select
                  aria-label="Filter by academic year"
                  value={academicYearId}
                  onChange={(e) => setAcademicYearId(e.target.value)}
                >
                  <option value="">All academic years</option>
                  {years.map((y) => (
                    <option key={y._id} value={y._id}>
                      {y.name}
                      {y.isCurrent ? " (Current)" : ""}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(["all", "draft", "published"] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-semibold capitalize transition",
                      statusFilter === status
                        ? "border-primary-600 bg-primary-600 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                    )}
                  >
                    {status}
                  </button>
                ))}
              </div>

              {selectedDraftIds.length > 0 && (
                <div className="flex items-center gap-2 text-xs font-semibold text-primary-700">
                  <span>{selectedDraftIds.length} draft(s) selected</span>
                  <button
                    type="button"
                    className="underline hover:text-primary-900"
                    onClick={() => setSelectedDraftIds([])}
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {examsQuery.isLoading ? (
              <div className="space-y-3 p-6">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : examsQuery.isError ? (
              <div className="px-6 py-14 text-center">
                <ClipboardList className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-3 font-semibold text-slate-900">Unable to load exams</p>
                <Button className="mt-4" size="sm" variant="outline" onClick={() => examsQuery.refetch()}>
                  Try again
                </Button>
              </div>
            ) : !filteredExams.length ? (
              <div className="px-6 py-14 text-center text-sm text-slate-500">
                No exams match the selected filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="w-10 px-4 py-3.5 text-center">Sel</th>
                      <th className="px-4 py-3.5">Exam</th>
                      <th className="px-4 py-3.5">Class</th>
                      <th className="px-4 py-3.5">Subjects</th>
                      <th className="px-4 py-3.5">Schedule</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-5 py-3.5 text-right">Workspace Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredExams.map((exam) => {
                      const isDraft = exam.status === "draft";
                      const checked = selectedDraftIds.includes(exam._id);
                      return (
                        <tr key={exam._id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3.5 text-center">
                            {isDraft && canPublishExams ? (
                              <input
                                type="checkbox"
                                aria-label={`Select ${exam.name} for bulk publish`}
                                checked={checked}
                                onChange={() => toggleDraftSelection(exam._id)}
                                className="h-4 w-4 rounded border-slate-300"
                              />
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="text-sm font-semibold text-slate-900">{exam.name}</p>
                            <p className="text-xs text-slate-500">
                              {exam.examType || "Assessment"} · {refLabel(exam.academicYearId, "")}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-sm font-medium text-slate-700">
                            {refLabel(exam.classId)}
                          </td>
                          <td className="px-4 py-3.5 text-sm tabular-nums text-slate-700">
                            {exam.subjects?.length ?? 0}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-xs font-medium text-slate-600">
                            {toDateInputValue(exam.startDate)} <span className="mx-1 text-slate-400">to</span>{" "}
                            {toDateInputValue(exam.endDate)}
                          </td>
                          <td className="px-4 py-3.5">
                            <Badge variant={exam.status === "published" ? "success" : "warning"}>
                              {exam.status}
                            </Badge>
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex flex-wrap justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setActiveExamId(exam._id);
                                  setView("gradebook");
                                }}
                              >
                                <Layers className="mr-1 h-3.5 w-3.5" />
                                Gradebook
                              </Button>
                              {isDraft && canWriteExams && (
                                <Button size="sm" variant="ghost" onClick={() => openEditModal(exam)}>
                                  <Edit3 className="mr-1 h-3.5 w-3.5" />
                                  Edit
                                </Button>
                              )}
                              {isDraft && canPublishExams && (
                                <Button
                                  size="sm"
                                  onClick={() => {
                                    setPublishTargetExam(exam);
                                    setPublishTemplateId("");
                                    setPublishModalMode("single");
                                  }}
                                >
                                  <Send className="mr-1 h-3.5 w-3.5" />
                                  Publish
                                </Button>
                              )}
                              {!isDraft && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => {
                                    setActiveExamId(exam._id);
                                    setView("lookup");
                                  }}
                                >
                                  <BarChart3 className="mr-1 h-3.5 w-3.5" />
                                  Analytics
                                </Button>
                              )}
                            </div>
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

      {/* TAB 2: CLASS GRADEBOOK SPREADSHEET */}
      {view === "gradebook" && (
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4 sm:p-5">
              <div className="grid gap-4 md:grid-cols-[1.4fr_1fr_auto] md:items-end">
                <Select
                  label="Select Exam for Gradebook"
                  value={activeExamId}
                  onChange={(e) => setActiveExamId(e.target.value)}
                >
                  <option value="">Choose an exam...</option>
                  {exams.map((exam) => (
                    <option key={exam._id} value={exam._id}>
                      {exam.name} — {refLabel(exam.classId)} ({exam.status})
                    </option>
                  ))}
                </Select>

                <Input
                  label="Filter Students"
                  value={gradebookSearch}
                  onChange={(e) => setGradebookSearch(e.target.value)}
                  placeholder="Name or admission no..."
                  leftIcon={<Search className="h-4 w-4" />}
                />

                {activeExam?.status === "draft" && canWriteMarks && (
                  <Button
                    loading={savingAll}
                    disabled={dirtyStudentIds.size === 0}
                    onClick={saveAllModifiedRows}
                  >
                    <Save className="mr-1.5 h-4 w-4" />
                    Save All ({dirtyStudentIds.size})
                  </Button>
                )}
              </div>

              {activeExam && (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <Badge variant={activeExam.status === "published" ? "success" : "warning"}>
                    {activeExam.status === "published" ? "Published · Locked" : "Draft · Editable"}
                  </Badge>
                  <span>
                    Class: <strong className="text-slate-900">{refLabel(activeExam.classId)}</strong>
                  </span>
                  <span>·</span>
                  <span>{activeExam.subjects.length} subjects</span>
                  <span>·</span>
                  <span>
                    {examResults.length} of {students.length} students graded
                  </span>
                  {activeExam.status === "published" && canCorrectMarks && (
                    <span className="ml-auto inline-flex items-center gap-1 font-semibold text-amber-700">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Click any score to run an audited correction
                    </span>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardContent className="p-0">
              {!activeExam ? (
                <div className="px-6 py-16 text-center">
                  <Layers className="mx-auto h-12 w-12 text-slate-300" />
                  <h3 className="mt-4 text-base font-bold text-slate-900">Select an Exam</h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Choose an exam above to open the spreadsheet gradebook for the entire class.
                  </p>
                </div>
              ) : studentsQuery.isLoading || examResultsQuery.isLoading ? (
                <div className="space-y-3 p-6">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
                  ))}
                </div>
              ) : !filteredGradebookStudents.length ? (
                <div className="px-6 py-14 text-center text-sm text-slate-500">
                  No active students found for this exam's class.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[840px] text-left">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="px-4 py-3">Student</th>
                        {activeExam.subjects.map((subject) => (
                          <th key={getSubjectId(subject)} className="px-3 py-3 text-center">
                            <div className="font-bold text-slate-800">{getSubjectName(subject)}</div>
                            <div className="text-[10px] font-medium normal-case text-slate-400">
                              Max {subject.maxMarks} · Pass {subject.passMarks}
                            </div>
                          </th>
                        ))}
                        <th className="px-3 py-3 text-center">Preview</th>
                        <th className="px-4 py-3 text-right">Row</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredGradebookStudents.map((student) => {
                        const rowMap = gradebookMatrix[student._id] ?? {};
                        const evaluation = evaluateStudentMarks(
                          activeExam.subjects,
                          rowMap,
                          activeExam.gradeRules,
                        );
                        const isDirty = dirtyStudentIds.has(student._id);
                        const isPublished = activeExam.status === "published";
                        const hasResult = examResults.some((r) => refId(r.studentId) === student._id);

                        return (
                          <tr
                            key={student._id}
                            className={cn(
                              "transition-colors hover:bg-slate-50/70",
                              isDirty && "bg-primary-50/30",
                            )}
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold text-slate-900">
                                    {student.firstName} {student.lastName}
                                  </p>
                                  <p className="font-mono text-[11px] text-slate-500">
                                    {student.admissionNo}
                                    {isDirty && (
                                      <span className="ml-2 font-sans font-bold text-primary-700">· Modified</span>
                                    )}
                                  </p>
                                </div>
                              </div>
                            </td>

                            {activeExam.subjects.map((subject) => {
                              const subId = getSubjectId(subject);
                              const cell = rowMap[subId] ?? { value: "", absent: false };
                              const numericVal = Number(cell.value);
                              const invalid =
                                !cell.absent &&
                                cell.value.trim() !== "" &&
                                (Number.isNaN(numericVal) || numericVal < 0 || numericVal > subject.maxMarks);

                              return (
                                <td key={subId} className="px-2.5 py-3 text-center">
                                  {isPublished ? (
                                    <div className="inline-flex items-center gap-1">
                                      <span
                                        className={cn(
                                          "inline-flex min-w-12 justify-center rounded-lg border px-2 py-1 text-xs font-bold tabular-nums",
                                          cell.absent
                                            ? "border-rose-200 bg-rose-50 text-rose-700"
                                            : "border-slate-200 bg-slate-50 text-slate-800",
                                        )}
                                      >
                                        {cell.absent ? "AB" : cell.value || "—"}
                                      </span>
                                      {canCorrectMarks && hasResult && (
                                        <button
                                          type="button"
                                          title={`Correct ${getSubjectName(subject)} mark`}
                                          onClick={() => {
                                            setCorrectionTarget({
                                              studentId: student._id,
                                              studentName: `${student.firstName} ${student.lastName}`,
                                              subjectId: subId,
                                              subjectName: getSubjectName(subject),
                                              maxMarks: subject.maxMarks,
                                              currentValue: cell.absent ? 0 : Number(cell.value || 0),
                                              currentAbsent: cell.absent,
                                            });
                                            setCorrectionValue(cell.absent ? "0" : cell.value || "0");
                                            setCorrectionAbsent(cell.absent);
                                            setCorrectionReason("");
                                          }}
                                          className="rounded-md p-1 text-slate-400 hover:bg-amber-50 hover:text-amber-700"
                                        >
                                          <Edit3 className="h-3.5 w-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  ) : (
                                    <div className="inline-flex items-center gap-1">
                                      <input
                                        type="number"
                                        min={0}
                                        max={subject.maxMarks}
                                        disabled={!canWriteMarks || cell.absent}
                                        aria-label={`${student.firstName} ${getSubjectName(subject)} marks`}
                                        value={cell.absent ? "0" : cell.value}
                                        onChange={(e) => updateCell(student._id, subId, { value: e.target.value })}
                                        className={cn(
                                          "h-9 w-16 rounded-lg border px-2 text-center text-xs font-semibold tabular-nums outline-none transition",
                                          invalid
                                            ? "border-rose-500 bg-rose-50 text-rose-900"
                                            : "border-slate-300 bg-white text-slate-900 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20",
                                          cell.absent && "bg-slate-100 text-slate-400",
                                        )}
                                      />
                                      <button
                                        type="button"
                                        disabled={!canWriteMarks}
                                        title="Toggle Absent"
                                        onClick={() =>
                                          updateCell(student._id, subId, {
                                            absent: !cell.absent,
                                            value: !cell.absent ? "0" : "",
                                          })
                                        }
                                        className={cn(
                                          "h-9 rounded-lg border px-1.5 text-[10px] font-bold transition",
                                          cell.absent
                                            ? "border-rose-600 bg-rose-600 text-white"
                                            : "border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100",
                                        )}
                                      >
                                        AB
                                      </button>
                                    </div>
                                  )}
                                </td>
                              );
                            })}

                            <td className="whitespace-nowrap px-3 py-3 text-center">
                              {evaluation.complete ? (
                                <div className="flex flex-col items-center gap-0.5">
                                  <span className="text-xs font-bold tabular-nums text-slate-900">
                                    {evaluation.obtainedMarks}/{evaluation.totalMarks} ({evaluation.percentage}%)
                                  </span>
                                  <Badge variant={evaluation.result === "pass" ? "success" : "danger"}>
                                    {evaluation.grade} · {evaluation.result}
                                  </Badge>
                                </div>
                              ) : evaluation.errors.length > 0 ? (
                                <Badge variant="danger">Invalid</Badge>
                              ) : (
                                <span className="text-xs text-slate-400">
                                  {evaluation.enteredCount}/{evaluation.totalSubjects}
                                </span>
                              )}
                            </td>

                            <td className="px-4 py-3 text-right">
                              {isPublished ? (
                                <Badge variant={hasResult ? "success" : "secondary"}>
                                  {hasResult ? "Locked" : "Unmarked"}
                                </Badge>
                              ) : (
                                <Button
                                  size="sm"
                                  variant={isDirty ? "primary" : "outline"}
                                  loading={savingStudentId === student._id}
                                  disabled={!canWriteMarks || !evaluation.complete}
                                  onClick={() => saveStudentRow(student._id)}
                                >
                                  Save
                                </Button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
            {activeExam?.status === "draft" && dirtyStudentIds.size > 0 && (
              <CardFooter className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-medium text-slate-600">
                  {dirtyStudentIds.size} student row(s) have unsaved edits.
                </p>
                <Button size="sm" loading={savingAll} onClick={saveAllModifiedRows}>
                  <Save className="mr-1.5 h-4 w-4" />
                  Save All Modified Rows
                </Button>
              </CardFooter>
            )}
          </Card>
        </div>
      )}

      {/* TAB 3: RESULTS & CLASS ANALYTICS */}
      {view === "lookup" && (
        <div className="space-y-5">
          <Card>
            <CardContent className="p-4 sm:p-5">
              <div className="grid gap-4 md:grid-cols-[1.5fr_1fr_auto] md:items-end">
                <Select
                  label="Select Exam"
                  value={activeExamId}
                  onChange={(e) => setActiveExamId(e.target.value)}
                >
                  <option value="">Choose an exam...</option>
                  {exams.map((exam) => (
                    <option key={exam._id} value={exam._id}>
                      {exam.name} — {refLabel(exam.classId)} ({exam.status})
                    </option>
                  ))}
                </Select>
                <Input
                  label="Search Student"
                  value={resultSearch}
                  onChange={(e) => setResultSearch(e.target.value)}
                  placeholder="Student name or admission no..."
                  leftIcon={<Search className="h-4 w-4" />}
                />
                <Button
                  variant="outline"
                  disabled={!analytics.rankedResults.length}
                  onClick={exportMeritCsv}
                >
                  <Download className="mr-1.5 h-4 w-4" />
                  Export Merit CSV
                </Button>
              </div>
            </CardContent>
          </Card>

          {!activeExam ? (
            <Card>
              <CardContent className="py-16 text-center">
                <BarChart3 className="mx-auto h-12 w-12 text-slate-300" />
                <p className="mt-3 font-semibold text-slate-900">Select an exam to inspect class analytics</p>
              </CardContent>
            </Card>
          ) : examResultsQuery.isLoading ? (
            <Card>
              <CardContent className="space-y-3 p-6">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </CardContent>
            </Card>
          ) : !analytics.evaluatedCount ? (
            <Card>
              <CardContent className="py-14 text-center">
                <Users className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-3 font-semibold text-slate-900">No results entered for this exam yet</p>
                <p className="mt-1 text-sm text-slate-500">
                  Switch to the Class Gradebook tab to capture marks.
                </p>
                <Button className="mt-4" size="sm" variant="outline" onClick={() => setView("gradebook")}>
                  Open Gradebook
                </Button>
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Analytics KPIs */}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Card>
                  <CardContent className="p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Evaluated</p>
                    <p className="mt-1.5 text-2xl font-bold text-slate-950">
                      <SpringNumber value={analytics.evaluatedCount} />
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {analytics.passCount} passed · {analytics.failCount} failed
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Pass Rate</p>
                    <p className="mt-1.5 text-2xl font-bold text-emerald-700">
                      <SpringNumber value={analytics.passRate} formatter={(v) => `${Math.round(v)}%`} />
                    </p>
                    <p className="mt-1 text-xs text-slate-500">Overall cohort clearance</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-primary-700">Class Average</p>
                    <p className="mt-1.5 text-2xl font-bold text-slate-950">
                      <SpringNumber value={analytics.averagePercentage} formatter={(v) => `${v.toFixed(1)}%`} />
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Range {analytics.lowestPercentage}% – {analytics.highestPercentage}%
                    </p>
                  </CardContent>
                </Card>

                <Card className="border-amber-200/80 bg-gradient-to-br from-amber-50/70 to-white">
                  <CardContent className="flex items-start justify-between gap-2 p-5">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">Top Performer</p>
                      <p className="mt-1.5 truncate text-lg font-bold text-slate-950">
                        {analytics.topper?.studentName ?? "—"}
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-amber-800">
                        {analytics.topper
                          ? `${analytics.topper.percentage}% · Grade ${analytics.topper.grade}`
                          : "—"}
                      </p>
                    </div>
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                      <Trophy className="h-5 w-5" />
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Charts */}
              <div className="grid gap-5 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <h3 className="text-sm font-bold text-slate-900">Grade Distribution</h3>
                    <p className="text-xs text-slate-500">Number of students per grade bracket</p>
                  </CardHeader>
                  <CardContent>
                    <div className="h-60">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={analytics.gradeDistribution} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                          <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="grade" tick={{ fontSize: 12, fill: "#475569" }} axisLine={false} tickLine={false} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                          <Tooltip />
                          <Bar dataKey="count" name="Students" fill="var(--chart-primary)" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <h3 className="text-sm font-bold text-slate-900">Subject Performance (%)</h3>
                    <p className="text-xs text-slate-500">Average percentage scored per subject</p>
                  </CardHeader>
                  <CardContent>
                    <div className="h-60">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={analytics.subjectAverages} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                          <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} axisLine={false} tickLine={false} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                          <Tooltip formatter={(val) => [`${val}%`, "Average"]} />
                          <Bar dataKey="avgPercent" name="Avg %" fill="var(--chart-success)" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Ranked Merit Table */}
              <Card className="overflow-hidden">
                <CardHeader>
                  <h3 className="text-base font-bold text-slate-950">Class Merit List & Report Cards</h3>
                  <p className="text-xs text-slate-500">
                    Ranked by percentage. Official PDF report cards are available for published results.
                  </p>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[700px] text-left">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          <th className="px-5 py-3">Rank</th>
                          <th className="px-4 py-3">Student</th>
                          <th className="px-4 py-3">Score</th>
                          <th className="px-4 py-3">Percentage</th>
                          <th className="px-4 py-3">Grade & Status</th>
                          <th className="px-5 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRankedResults.map((row) => (
                          <tr key={row._id} className="hover:bg-slate-50/70">
                            <td className="px-5 py-3.5">
                              <span
                                className={cn(
                                  "inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold",
                                  row.rank === 1
                                    ? "bg-amber-100 text-amber-800"
                                    : row.rank <= 3
                                      ? "bg-primary-100 text-primary-800"
                                      : "bg-slate-100 text-slate-600",
                                )}
                              >
                                #{row.rank}
                              </span>
                            </td>
                            <td className="px-4 py-3.5">
                              <p className="text-sm font-semibold text-slate-900">{row.studentName}</p>
                              <p className="font-mono text-[11px] text-slate-500">{row.admissionNo}</p>
                            </td>
                            <td className="px-4 py-3.5 text-sm font-semibold tabular-nums text-slate-700">
                              {row.obtainedMarks} / {row.totalMarks}
                            </td>
                            <td className="px-4 py-3.5 text-sm font-bold tabular-nums text-slate-950">
                              {row.percentage}%
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-1.5">
                                <Badge variant="info">{row.grade}</Badge>
                                <Badge variant={row.result === "pass" ? "success" : "danger"}>
                                  {row.result}
                                </Badge>
                              </div>
                            </td>
                            <td className="px-5 py-3.5">
                              <div className="flex flex-wrap justify-end gap-1.5">
                                <Button size="sm" variant="outline" onClick={() => setInspectResult(row)}>
                                  <Award className="mr-1 h-3.5 w-3.5" />
                                  Breakdown
                                </Button>
                                {row.status === "published" && (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    loading={downloadingPdfId === row._id}
                                    onClick={() => downloadPdfReportCard(row)}
                                  >
                                    <FileText className="mr-1 h-3.5 w-3.5" />
                                    PDF
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </div>
      )}

      {/* TAB 4: SEATING PLANNER */}
      {view === "seating" && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-950">Exam Room Seating Planner</h2>
              <p className="text-xs text-slate-500">Pick a class to load its roster onto the drag-and-drop canvas.</p>
            </div>
            <div className="w-full sm:w-60">
              <Select
                aria-label="Select class for seating planner"
                value={activeExamClassId}
                onChange={(e) => {
                  setClassId(e.target.value);
                  setActiveExamId("");
                }}
              >
                <option value="">Select class...</option>
                {classes.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.displayName || c.name}
                  </option>
                ))}
              </Select>
            </div>
          </CardHeader>
          <CardContent className="p-5 sm:p-6">
            <SeatingPlanner students={students} />
          </CardContent>
        </Card>
      )}

      {/* MODAL: CREATE / EDIT EXAM */}
      <Modal
        isOpen={examModalOpen}
        onClose={() => setExamModalOpen(false)}
        title={editingExam ? `Edit Exam — ${editingExam.name}` : "Create Draft Exam"}
        size="lg"
      >
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
            <strong className="text-slate-900">Draft-first workflow:</strong> Marks can be entered and edited freely
            until published. Standard A+ to F grade rules are attached automatically.
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Input
              label="Exam Name"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="First Term Examination"
            />
            <Input
              label="Exam Type"
              value={formExamType}
              onChange={(e) => setFormExamType(e.target.value)}
              placeholder="Term / Unit Test / Pre-Board"
            />
            <Select
              label="Class"
              value={formClassId}
              disabled={Boolean(editingExam)}
              onChange={(e) => {
                setFormClassId(e.target.value);
                setSelectedSubjects({});
              }}
            >
              <option value="">Select class</option>
              {classes.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.displayName || c.name}
                </option>
              ))}
            </Select>
            <Select
              label="Academic Year"
              value={formYearId}
              disabled={Boolean(editingExam)}
              onChange={(e) => setFormYearId(e.target.value)}
            >
              <option value="">Select academic year</option>
              {years.map((y) => (
                <option key={y._id} value={y._id}>
                  {y.name}
                  {y.isCurrent ? " (Current)" : ""}
                </option>
              ))}
            </Select>
            <Input
              label="Start Date"
              type="date"
              value={formStartDate}
              onChange={(e) => setFormStartDate(e.target.value)}
            />
            <Input
              label="End Date"
              type="date"
              value={formEndDate}
              onChange={(e) => setFormEndDate(e.target.value)}
            />
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-slate-900">Exam Subjects & Passing Thresholds</p>
                <p className="text-xs text-slate-500">Select subjects and configure maximum & passing marks.</p>
              </div>
              <div className="flex items-center gap-2">
                {formSubjects.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      if (Object.keys(selectedSubjects).length === formSubjects.length) {
                        setSelectedSubjects({});
                      } else {
                        const all: SubjectSelection = {};
                        for (const s of formSubjects) {
                          all[s._id] = selectedSubjects[s._id] ?? { maxMarks: 100, passMarks: 35 };
                        }
                        setSelectedSubjects(all);
                      }
                    }}
                  >
                    <Sparkles className="mr-1 h-3.5 w-3.5" />
                    {Object.keys(selectedSubjects).length === formSubjects.length ? "Clear All" : "Select All"}
                  </Button>
                )}
                <Badge variant="info">{Object.keys(selectedSubjects).length} selected</Badge>
              </div>
            </div>

            {!formClassId ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                Select a class to load its assigned subjects.
              </div>
            ) : formSubjectsQuery.isLoading ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : !formSubjects.length ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                No subjects are assigned to this class yet.
              </div>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {formSubjects.map((subject) => {
                  const cfg = selectedSubjects[subject._id];
                  return (
                    <div key={subject._id} className="rounded-xl border border-slate-200 p-3">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded border-slate-300"
                            checked={Boolean(cfg)}
                            onChange={(e) =>
                              setSelectedSubjects((prev) => {
                                const next = { ...prev };
                                if (e.target.checked) next[subject._id] = { maxMarks: 100, passMarks: 35 };
                                else delete next[subject._id];
                                return next;
                              })
                            }
                          />
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-slate-900">
                              {subject.name}
                            </span>
                            {subject.code && <span className="block text-xs text-slate-500">{subject.code}</span>}
                          </span>
                        </label>
                        {cfg && (
                          <div className="grid grid-cols-2 gap-2 sm:w-56">
                            <Input
                              type="number"
                              label="Max"
                              value={cfg.maxMarks}
                              onChange={(e) =>
                                setSelectedSubjects((prev) => ({
                                  ...prev,
                                  [subject._id]: { ...prev[subject._id], maxMarks: Number(e.target.value) },
                                }))
                              }
                            />
                            <Input
                              type="number"
                              label="Pass"
                              value={cfg.passMarks}
                              onChange={(e) =>
                                setSelectedSubjects((prev) => ({
                                  ...prev,
                                  [subject._id]: { ...prev[subject._id], passMarks: Number(e.target.value) },
                                }))
                              }
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setExamModalOpen(false)}>
              Cancel
            </Button>
            <Button disabled={formDisabled} loading={saveExamMutation.isPending} onClick={() => saveExamMutation.mutate()}>
              {editingExam ? "Save Changes" : "Create Draft"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL: PUBLISH / BULK PUBLISH */}
      <Modal
        isOpen={publishModalMode !== null}
        onClose={() => setPublishModalMode(null)}
        title={
          publishModalMode === "bulk"
            ? `Bulk Publish ${selectedDraftIds.length} Exam(s)`
            : `Publish Exam — ${publishTargetExam?.name ?? ""}`
        }
        size="md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Publishing locks normal marks entry, generates student report cards, and queues parent/student result
            notifications.
          </p>
          <Select
            label="Result Template (Optional)"
            value={publishTemplateId}
            onChange={(e) => setPublishTemplateId(e.target.value)}
          >
            <option value="">Use school default template</option>
            {templates.map((t) => (
              <option key={t._id} value={t._id}>
                {t.name} — {t.type.replace(/_/g, " ")}
                {t.isDefault ? " (Default)" : ""}
              </option>
            ))}
          </Select>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setPublishModalMode(null)}>
              Cancel
            </Button>
            <Button
              loading={publishSingleMutation.isPending || bulkPublishMutation.isPending}
              onClick={() =>
                publishModalMode === "bulk" ? bulkPublishMutation.mutate() : publishSingleMutation.mutate()
              }
            >
              <Send className="mr-1.5 h-4 w-4" />
              {publishModalMode === "bulk" ? "Publish Selected" : "Publish Now"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL: AUDITED RESULT CORRECTION */}
      <Modal
        isOpen={correctionTarget !== null}
        onClose={() => setCorrectionTarget(null)}
        title="Audited Result Correction"
        size="md"
      >
        {correctionTarget && (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              <p className="font-bold">
                {correctionTarget.studentName} · {correctionTarget.subjectName}
              </p>
              <p className="mt-1">
                Current value:{" "}
                <strong>{correctionTarget.currentAbsent ? "Absent" : correctionTarget.currentValue}</strong> (Max{" "}
                {correctionTarget.maxMarks}). Percentage, grade, and pass/fail status will be recalculated
                automatically.
              </p>
            </div>

            <div className="flex items-end gap-4">
              <div className="flex-1">
                <Input
                  type="number"
                  min={0}
                  max={correctionTarget.maxMarks}
                  disabled={correctionAbsent}
                  label="Corrected Marks"
                  value={correctionAbsent ? "0" : correctionValue}
                  onChange={(e) => setCorrectionValue(e.target.value)}
                />
              </div>
              <label className="flex cursor-pointer items-center gap-2 pb-3 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={correctionAbsent}
                  onChange={(e) => {
                    setCorrectionAbsent(e.target.checked);
                    if (e.target.checked) setCorrectionValue("0");
                  }}
                />
                Mark Absent
              </label>
            </div>

            <div>
              <label className="label" htmlFor="exam-correction-reason">
                Audit Reason (required, min 3 characters)
              </label>
              <textarea
                id="exam-correction-reason"
                rows={3}
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                placeholder="e.g. Rechecking approved by examination committee (+4 marks in Q3)"
                className="input h-auto py-2.5"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <Button variant="secondary" onClick={() => setCorrectionTarget(null)}>
                Cancel
              </Button>
              <Button
                loading={correctResultMutation.isPending}
                disabled={correctionReason.trim().length < 3}
                onClick={() => correctResultMutation.mutate()}
              >
                Apply Audited Correction
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL: STUDENT RESULT BREAKDOWN */}
      <Modal
        isOpen={inspectResult !== null}
        onClose={() => setInspectResult(null)}
        title={inspectResult ? `${inspectResult.studentName} — Result Breakdown` : "Result"}
        size="md"
      >
        {inspectResult && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <p className="text-sm font-bold text-slate-950">{inspectResult.studentName}</p>
                <p className="font-mono text-xs text-slate-500">
                  {inspectResult.admissionNo} · Rank #{inspectResult.rank}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="info">
                  {inspectResult.obtainedMarks}/{inspectResult.totalMarks} ({inspectResult.percentage}%)
                </Badge>
                <Badge variant={inspectResult.result === "pass" ? "success" : "danger"}>
                  {inspectResult.grade} · {inspectResult.result}
                </Badge>
              </div>
            </div>

            <div className="space-y-2">
              {inspectResult.marks.map((mark) => {
                const subId = getSubjectId(mark);
                const cfg = activeExam?.subjects.find((s) => getSubjectId(s) === subId);
                const code = getSubjectCode(mark);
                return (
                  <div
                    key={subId}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{getSubjectName(mark)}</p>
                      <p className="text-xs text-slate-500">
                        {code ? `${code} · ` : ""}Max {cfg?.maxMarks ?? "—"} · Pass {cfg?.passMarks ?? "—"}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "text-sm font-bold tabular-nums",
                        mark.absent || (cfg && mark.value < cfg.passMarks)
                          ? "text-rose-700"
                          : "text-slate-900",
                      )}
                    >
                      {mark.absent ? "Absent" : mark.value}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <Button variant="secondary" onClick={() => setInspectResult(null)}>
                Close
              </Button>
              {inspectResult.status === "published" && (
                <Button
                  loading={downloadingPdfId === inspectResult._id}
                  onClick={() => downloadPdfReportCard(inspectResult)}
                >
                  <FileText className="mr-1.5 h-4 w-4" />
                  Download Official PDF
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
