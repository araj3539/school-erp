import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CalendarClock,
  ClipboardList,
  Download,
  Edit3,
  FileText,
  Paperclip,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  X,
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
import { ErrorState } from "../components/ui/ErrorState";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Modal } from "../components/ui/Modal";
import { Badge } from "../components/ui/Badge";
import { SegmentedTabs } from "../components/motion/SegmentedTabs";
import { SpringNumber } from "../components/motion/SpringNumber";
import {
  classifyHomeworkDueState,
  formatFileSize,
  homeworkListToCsv,
  summarizeHomework,
  type HomeworkDueState,
  type HomeworkItem,
} from "../components/homework/homeworkHelpers";
import { shiftCalendarDate } from "../components/attendance/attendanceHelpers";
import { loadPages } from "../lib/loadPages";
import api, { getApiErrorMessage } from "../lib/api";
import { useAuth } from "../hooks";
import { useUIStore } from "../store/uiStore";
import { cn, localCalendarDate, toDateInputValue } from "../utils";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_FILES = 10;
const ACCEPTED_FILES = ".pdf,.png,.jpg,.jpeg,.gif,.webp,.txt,.doc,.docx,.ppt,.pptx,.xls,.xlsx";

function extractId(value?: string | { _id: string } | null): string {
  if (!value) return "";
  return typeof value === "string" ? value : value._id;
}

function dueBadge(state: HomeworkDueState) {
  switch (state) {
    case "overdue":
      return { label: "Overdue", variant: "danger" as const };
    case "due_today":
      return { label: "Due Today", variant: "warning" as const };
    case "due_soon":
      return { label: "Due Soon", variant: "info" as const };
    default:
      return { label: "Upcoming", variant: "success" as const };
  }
}

export default function HomeworkPage() {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const addToast = useUIStore((state) => state.addToast);
  const canWrite = hasPermission("homework:write");

  const today = useMemo(() => localCalendarDate(), []);
  const [activeTab, setActiveTab] = useState("assignments");

  // List filters
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [academicYearId, setAcademicYearId] = useState("");
  const [search, setSearch] = useState("");
  const [dueFilter, setDueFilter] = useState<"all" | HomeworkDueState>("all");

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<HomeworkItem | null>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formClassId, setFormClassId] = useState("");
  const [formSectionId, setFormSectionId] = useState("");
  const [formSubjectId, setFormSubjectId] = useState("");
  const [formYearId, setFormYearId] = useState("");
  const [formAssignedDate, setFormAssignedDate] = useState(today);
  const [formDueDate, setFormDueDate] = useState(() => shiftCalendarDate(today, 3));
  const [attachmentFiles, setAttachmentFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState("");

  // Attachments Manager modal for existing homework
  const [filesTargetId, setFilesTargetId] = useState<string | null>(null);
  const [uploadingExtra, setUploadingExtra] = useState(false);
  const extraFileInputRef = useRef<HTMLInputElement | null>(null);

  const { data: classes } = useQuery({
    queryKey: ["classes", "homework"],
    queryFn: async () => (await api.get("/academics/classes?limit=100")).data,
  });

  const { data: years } = useQuery({
    queryKey: ["academicYears", "homework"],
    queryFn: async () => (await api.get("/academic-years")).data,
  });

  const { data: filterSubjects } = useQuery({
    queryKey: ["subjects", "homework-filter", classId],
    enabled: !!classId,
    queryFn: async () => (await api.get(`/academics/subjects?classId=${classId}`)).data,
  });

  const { data: filterSections } = useQuery({
    queryKey: ["sections", "homework-filter", classId],
    enabled: !!classId,
    queryFn: async () => (await api.get(`/academics/sections?classId=${classId}`)).data,
  });

  const { data: formSubjects } = useQuery({
    queryKey: ["subjects", "homework-form", formClassId],
    enabled: !!formClassId && modalOpen,
    queryFn: async () => (await api.get(`/academics/subjects?classId=${formClassId}`)).data,
  });

  const { data: formSections } = useQuery({
    queryKey: ["sections", "homework-form", formClassId],
    enabled: !!formClassId && modalOpen,
    queryFn: async () => (await api.get(`/academics/sections?classId=${formClassId}`)).data,
  });

  const { data: homeworkData, isLoading, isError, refetch } = useQuery({
    queryKey: ["homework", classId, sectionId, subjectId, academicYearId],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ limit: "100" });
      if (classId) params.set("classId", classId);
      if (sectionId) params.set("sectionId", sectionId);
      if (subjectId) params.set("subjectId", subjectId);
      if (academicYearId) params.set("academicYearId", academicYearId);
      return loadPages("/homework", params, signal);
    },
  });

  const allItems = useMemo(() => (homeworkData?.data ?? []) as HomeworkItem[], [homeworkData?.data]);
  const summary = useMemo(() => summarizeHomework(allItems, today), [allItems, today]);

  const filesTarget = useMemo(
    () => allItems.find((item) => item._id === filesTargetId) ?? null,
    [allItems, filesTargetId],
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems.filter((item) => {
      const state = classifyHomeworkDueState(item.dueDate, today);
      if (dueFilter !== "all" && state !== dueFilter) return false;
      if (!q) return true;
      const subjectName = typeof item.subjectId === "object" ? item.subjectId?.name ?? "" : "";
      const className = typeof item.classId === "object" ? item.classId?.displayName ?? item.classId?.name ?? "" : "";
      return `${item.title} ${item.description ?? ""} ${subjectName} ${className}`.toLowerCase().includes(q);
    });
  }, [allItems, search, dueFilter, today]);

  const openCreateModal = () => {
    setEditingItem(null);
    setFormTitle("");
    setFormDescription("");
    setFormClassId(classId || "");
    setFormSectionId(sectionId || "");
    setFormSubjectId(subjectId || "");
    setFormYearId(years?.data?.find((y: any) => y.isCurrent)?._id || academicYearId || "");
    setFormAssignedDate(today);
    setFormDueDate(shiftCalendarDate(today, 3));
    setAttachmentFiles([]);
    setFileError("");
    setModalOpen(true);
  };

  const openEditModal = (item: HomeworkItem) => {
    setEditingItem(item);
    setFormTitle(item.title);
    setFormDescription(item.description ?? "");
    setFormClassId(extractId(item.classId));
    setFormSectionId(extractId(item.sectionId));
    setFormSubjectId(extractId(item.subjectId));
    setFormYearId(extractId(item.academicYearId));
    setFormAssignedDate(toDateInputValue(item.assignedDate));
    setFormDueDate(toDateInputValue(item.dueDate));
    setAttachmentFiles([]);
    setFileError("");
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        title: formTitle.trim(),
        description: formDescription.trim() || undefined,
        classId: formClassId,
        sectionId: formSectionId || undefined,
        subjectId: formSubjectId,
        academicYearId: formYearId,
        assignedDate: formAssignedDate,
        dueDate: formDueDate,
      };
      if (editingItem) {
        return (await api.patch(`/homework/${editingItem._id}`, payload)).data;
      }
      const response = await api.post("/homework", payload);
      const created = response.data.homework;
      for (const file of attachmentFiles) {
        const formData = new FormData();
        formData.append("file", file);
        await api.post(`/homework/${created._id}/attachments`, formData);
      }
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["homework"] });
      setModalOpen(false);
      setEditingItem(null);
      setAttachmentFiles([]);
      addToast(editingItem ? "Homework assignment updated." : "Homework assigned and notifications queued.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to save homework."), "error"),
  });

  const chooseFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? []);
    if (selected.length + attachmentFiles.length > MAX_FILES) {
      setFileError("Choose up to 10 files per assignment.");
      event.target.value = "";
      return;
    }
    const valid = selected.filter((f) => f.size <= MAX_FILE_SIZE);
    setFileError(valid.length < selected.length ? "Files larger than 5 MB were excluded." : "");
    setAttachmentFiles((prev) => [...prev, ...valid]);
    event.target.value = "";
  };

  const uploadAdditionalAttachments = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!filesTarget) return;
    const selected = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!selected.length) return;
    const existingCount = filesTarget.attachments?.length ?? 0;
    if (existingCount + selected.length > MAX_FILES) {
      addToast(`Maximum ${MAX_FILES} files allowed per assignment.`, "error");
      return;
    }
    const oversized = selected.find((f) => f.size > MAX_FILE_SIZE);
    if (oversized) {
      addToast(`"${oversized.name}" exceeds the 5 MB file size limit.`, "error");
      return;
    }
    setUploadingExtra(true);
    try {
      for (const file of selected) {
        const fd = new FormData();
        fd.append("file", file);
        await api.post(`/homework/${filesTarget._id}/attachments`, fd);
      }
      await queryClient.invalidateQueries({ queryKey: ["homework"] });
      addToast(`Uploaded ${selected.length} attachment(s).`, "success");
    } catch (err) {
      addToast(getApiErrorMessage(err, "Failed to upload attachment."), "error");
    } finally {
      setUploadingExtra(false);
    }
  };

  const openAttachment = async (homeworkId: string, attachmentId: string) => {
    try {
      const response = await api.get(`/homework/${homeworkId}/attachments/${attachmentId}/url`);
      window.open(response.data.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      addToast(getApiErrorMessage(err, "Unable to open attachment."), "error");
    }
  };

  const deleteAttachment = async (homeworkId: string, attachmentId: string) => {
    try {
      await api.delete(`/homework/${homeworkId}/attachments/${attachmentId}`);
      await queryClient.invalidateQueries({ queryKey: ["homework"] });
      addToast("Attachment removed.", "success");
    } catch (err) {
      addToast(getApiErrorMessage(err, "Unable to remove attachment."), "error");
    }
  };

  const exportCsv = () => {
    if (!filteredItems.length) return;
    const csv = homeworkListToCsv(filteredItems, today);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `homework-register-${today}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    addToast("Homework register exported as CSV.", "success");
  };

  const saveDisabled =
    saveMutation.isPending ||
    !formTitle.trim() ||
    !formClassId ||
    !formSubjectId ||
    !formYearId ||
    !formAssignedDate ||
    !formDueDate;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary-700">
            <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Academics · Assignments & Attachments Studio</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Homework</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Assign and update classwork with private R2 attachments, monitor upcoming deadlines, and balance subject
            workload.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" disabled={!filteredItems.length} onClick={exportCsv}>
            <Download className="mr-1.5 h-4 w-4" />
            Export CSV
          </Button>
          {canWrite && (
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="mr-1.5 h-4 w-4" />
              Assign Homework
            </Button>
          )}
        </div>
      </header>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total Assignments", value: summary.total, note: "Matching selected filters", icon: ClipboardList, tone: "bg-slate-100 text-slate-700" },
          { label: "Due Soon / Today", value: summary.urgentCount, note: `${summary.dueToday} due today`, icon: CalendarClock, tone: "bg-amber-50 text-amber-700" },
          { label: "Past Due Date", value: summary.overdue, note: "Deadline passed", icon: AlertTriangle, tone: "bg-rose-50 text-rose-700" },
          { label: "With Files", value: summary.withAttachments, note: "Private study attachments", icon: Paperclip, tone: "bg-primary-50 text-primary-700" },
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

      {/* Tabs */}
      <SegmentedTabs
        items={[
          { value: "assignments", label: "Assignments Register" },
          { value: "insights", label: "Workload Insights" },
        ]}
        value={activeTab}
        onChange={setActiveTab}
        className="w-full sm:w-auto"
      />

      {/* Filter Bar */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Input
              aria-label="Search homework"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, subject..."
              leftIcon={<Search className="h-4 w-4" />}
            />
            <Select
              aria-label="Filter by class"
              value={classId}
              onChange={(e) => {
                setClassId(e.target.value);
                setSectionId("");
                setSubjectId("");
              }}
            >
              <option value="">All Classes</option>
              {classes?.data?.map((item: any) => (
                <option key={item._id} value={item._id}>
                  {item.displayName || item.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by section"
              value={sectionId}
              onChange={(e) => setSectionId(e.target.value)}
              disabled={!classId}
            >
              <option value="">All Sections</option>
              {filterSections?.data?.map((item: any) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by subject"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              disabled={!classId}
            >
              <option value="">All Subjects</option>
              {filterSubjects?.data?.map((item: any) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by academic year"
              value={academicYearId}
              onChange={(e) => setAcademicYearId(e.target.value)}
            >
              <option value="">All Academic Years</option>
              {years?.data?.map((item: any) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                  {item.isCurrent ? " (Current)" : ""}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { value: "all", label: `All (${summary.total})` },
                { value: "due_today", label: `Due Today (${summary.dueToday})` },
                { value: "due_soon", label: `Due Soon (${summary.dueSoon})` },
                { value: "overdue", label: `Past Due (${summary.overdue})` },
                { value: "upcoming", label: "Upcoming" },
              ] as const
            ).map((chip) => (
              <button
                key={chip.value}
                type="button"
                onClick={() => setDueFilter(chip.value)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-semibold transition",
                  dueFilter === chip.value
                    ? "border-primary-600 bg-primary-600 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                )}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* TAB 1: ASSIGNMENTS TABLE */}
      {activeTab === "assignments" && (
        <Card className="overflow-hidden">
          <CardContent className="p-0">
            {isError ? (
              <div className="p-6">
                <ErrorState message="Unable to load homework." onRetry={() => refetch()} />
              </div>
            ) : isLoading ? (
              <div className="space-y-3 p-6">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : !filteredItems.length ? (
              <div className="px-6 py-14 text-center">
                <BookOpen className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-slate-900">No homework found</p>
                <p className="mt-1 text-xs text-slate-500">Adjust filters or create a new assignment for a class.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-5 py-3">Assignment</th>
                      <th className="px-4 py-3">Class & Subject</th>
                      <th className="px-4 py-3">Schedule</th>
                      <th className="px-4 py-3">Files</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredItems.map((item) => {
                      const state = classifyHomeworkDueState(item.dueDate, today);
                      const badge = dueBadge(state);
                      const clsName =
                        typeof item.classId === "object"
                          ? item.classId?.displayName || item.classId?.name || "—"
                          : "—";
                      const secName = typeof item.sectionId === "object" && item.sectionId?.name ? ` · Sec ${item.sectionId.name}` : " · All Sec";
                      const subName = typeof item.subjectId === "object" ? item.subjectId?.name || "—" : "—";
                      const filesCount = item.attachments?.length ?? 0;

                      return (
                        <tr key={item._id} className="hover:bg-slate-50/70">
                          <td className="max-w-md px-5 py-3.5">
                            <p className="text-sm font-bold text-slate-950">{item.title}</p>
                            {item.description && (
                              <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{item.description}</p>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="text-sm font-semibold text-slate-800">{subName}</p>
                            <p className="text-xs text-slate-500">
                              {clsName}
                              {secName}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-slate-800">Due {item.dueDate}</span>
                              <Badge variant={badge.variant}>{badge.label}</Badge>
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-400">Assigned {item.assignedDate}</p>
                          </td>
                          <td className="px-4 py-3.5">
                            <button
                              type="button"
                              onClick={() => setFilesTargetId(item._id)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                            >
                              <Paperclip className="h-3.5 w-3.5 text-primary-600" />
                              {filesCount} {filesCount === 1 ? "file" : "files"}
                            </button>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button size="sm" variant="ghost" onClick={() => setFilesTargetId(item._id)}>
                                <FileText className="mr-1 h-3.5 w-3.5" />
                                Files
                              </Button>
                              {canWrite && (
                                <Button size="sm" variant="outline" onClick={() => openEditModal(item)}>
                                  <Edit3 className="mr-1 h-3.5 w-3.5" />
                                  Edit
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

      {/* TAB 2: WORKLOAD INSIGHTS */}
      {activeTab === "insights" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-primary-600" />
                <h2 className="text-sm font-bold text-slate-900">Assignments by Subject</h2>
              </div>
              <p className="text-xs text-slate-500">Spot subjects carrying the heaviest homework load</p>
            </CardHeader>
            <CardContent>
              {!summary.bySubject.length ? (
                <p className="py-12 text-center text-sm text-slate-500">No homework data to chart.</p>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={summary.bySubject.slice(0, 8)} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                      <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                      <Tooltip />
                      <Bar dataKey="count" name="Assignments" fill="var(--chart-primary)" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="text-sm font-bold text-slate-900">Assignments by Class</h2>
              <p className="text-xs text-slate-500">Distribution across classes in the current filter view</p>
            </CardHeader>
            <CardContent>
              {!summary.byClass.length ? (
                <p className="py-12 text-center text-sm text-slate-500">No class distribution available.</p>
              ) : (
                <div className="space-y-3">
                  {summary.byClass.map((entry) => {
                    const pct = summary.total ? Math.round((entry.count / summary.total) * 100) : 0;
                    return (
                      <div key={entry.name}>
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="text-slate-800">{entry.name}</span>
                          <span className="tabular-nums text-slate-500">
                            {entry.count} ({pct}%)
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-primary-600" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Modal: Create / Edit Homework */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? `Edit Homework — ${editingItem.title}` : "Assign Homework"}
        size="lg"
      >
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Input
              label="Title"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder="Chapter 3 exercises"
            />
            <Select
              label="Academic Year"
              value={formYearId}
              onChange={(e) => setFormYearId(e.target.value)}
            >
              <option value="">Select academic year</option>
              {years?.data?.map((item: any) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                  {item.isCurrent ? " (Current)" : ""}
                </option>
              ))}
            </Select>
            <Select
              label="Class"
              value={formClassId}
              onChange={(e) => {
                setFormClassId(e.target.value);
                setFormSectionId("");
                setFormSubjectId("");
              }}
            >
              <option value="">Select class</option>
              {classes?.data?.map((item: any) => (
                <option key={item._id} value={item._id}>
                  {item.displayName || item.name}
                </option>
              ))}
            </Select>
            <Select
              label="Section (optional)"
              value={formSectionId}
              onChange={(e) => setFormSectionId(e.target.value)}
              disabled={!formClassId}
            >
              <option value="">All sections</option>
              {formSections?.data?.map((item: any) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                </option>
              ))}
            </Select>
            <Select
              label="Subject"
              value={formSubjectId}
              onChange={(e) => setFormSubjectId(e.target.value)}
              disabled={!formClassId}
            >
              <option value="">Select subject</option>
              {formSubjects?.data?.map((item: any) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                </option>
              ))}
            </Select>
            <div className="grid grid-cols-2 gap-2">
              <Input
                label="Assigned Date"
                type="date"
                value={formAssignedDate}
                onChange={(e) => setFormAssignedDate(e.target.value)}
              />
              <Input
                label="Due Date"
                type="date"
                value={formDueDate}
                onChange={(e) => setFormDueDate(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="label" htmlFor="homework-instructions">
              Instructions / Description (optional)
            </label>
            <textarea
              id="homework-instructions"
              rows={3}
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="Page numbers, submission format, or reference notes..."
              className="input h-auto py-2.5"
            />
          </div>

          {!editingItem && (
            <div className="border-t border-slate-100 pt-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-bold text-slate-900">
                  <Paperclip className="mr-1 inline h-4 w-4" />
                  Private Attachments
                </p>
                <span className="text-xs text-slate-500">Max 10 files · 5 MB each</span>
              </div>
              <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/50 px-4 py-5 text-sm text-slate-600 transition hover:bg-slate-50">
                <Upload className="h-5 w-5 text-primary-600" />
                <span className="font-semibold text-slate-800">Click to attach worksheets or PDFs</span>
                <input
                  type="file"
                  className="sr-only"
                  multiple
                  accept={ACCEPTED_FILES}
                  onChange={chooseFiles}
                />
              </label>
              {fileError && (
                <p role="alert" className="mt-2 text-xs font-semibold text-rose-700">
                  {fileError}
                </p>
              )}
              {attachmentFiles.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  {attachmentFiles.map((file, idx) => (
                    <div
                      key={`${file.name}-${file.lastModified}`}
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      <span className="truncate font-semibold text-slate-800">
                        {file.name} <span className="font-normal text-slate-400">({formatFileSize(file.size)})</span>
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${file.name}`}
                        onClick={() => setAttachmentFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button disabled={saveDisabled} loading={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              <Save className="mr-1.5 h-4 w-4" />
              {editingItem ? "Save Changes" : "Assign Homework"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal: Attachments Manager */}
      <Modal
        isOpen={filesTarget !== null}
        onClose={() => setFilesTargetId(null)}
        title={filesTarget ? `Attachments — ${filesTarget.title}` : "Attachments"}
        size="md"
      >
        {filesTarget && (
          <div className="space-y-4">
            {filesTarget.description && (
              <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-5 text-slate-600">
                {filesTarget.description}
              </p>
            )}

            <div className="space-y-2">
              {(filesTarget.attachments ?? []).length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-sm text-slate-500">
                  No files attached to this assignment.
                </div>
              ) : (
                (filesTarget.attachments ?? []).map((att) => (
                  <div
                    key={att._id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{att.name}</p>
                      <p className="text-[11px] text-slate-400">{formatFileSize(att.size)}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openAttachment(filesTarget._id, att._id)}
                      >
                        <Download className="mr-1 h-3.5 w-3.5" />
                        Open
                      </Button>
                      {canWrite && (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Delete ${att.name}`}
                          onClick={() => deleteAttachment(filesTarget._id, att._id)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {canWrite && (filesTarget.attachments?.length ?? 0) < MAX_FILES && (
              <div className="border-t border-slate-100 pt-4">
                <input
                  ref={extraFileInputRef}
                  type="file"
                  multiple
                  accept={ACCEPTED_FILES}
                  className="sr-only"
                  onChange={uploadAdditionalAttachments}
                />
                <Button
                  size="sm"
                  variant="outline"
                  loading={uploadingExtra}
                  className="w-full"
                  onClick={() => extraFileInputRef.current?.click()}
                >
                  <Upload className="mr-1.5 h-4 w-4" />
                  Upload Additional Files ({filesTarget.attachments?.length ?? 0}/{MAX_FILES})
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
