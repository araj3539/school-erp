import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  ClipboardList,
  Download,
  Edit3,
  Paperclip,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { loadPages } from "../lib/loadPages";
import { Button } from "../components/ui/Button";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Modal } from "../components/ui/Modal";
import { Badge } from "../components/ui/Badge";
import { SpringNumber } from "../components/motion/SpringNumber";
import {
  classifyHomeworkDueState,
  formatFileSize,
  summarizeHomework,
  type HomeworkDueState,
  type HomeworkItem,
} from "../components/homework/homeworkHelpers";
import { shiftCalendarDate } from "../components/attendance/attendanceHelpers";
import api, { getApiErrorMessage } from "../lib/api";
import { useUIStore } from "../store/uiStore";
import { cn, localCalendarDate, toDateInputValue } from "../utils";

type OptionData = {
  academicYear: { _id: string; name: string };
  classes: { _id: string; displayName: string; sectionIds: string[] }[];
  sections: { _id: string; name: string; classId: string }[];
  subjects: { _id: string; name: string; code: string; classIds: string[] }[];
};

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_FILES = 10;
const ACCEPTED_FILES = ".pdf,.png,.jpg,.jpeg,.gif,.webp,.txt,.doc,.docx,.ppt,.pptx,.xls,.xlsx";

function extractId(val?: string | { _id: string } | null): string {
  if (!val) return "";
  return typeof val === "string" ? val : val._id;
}

export default function TeacherHomeworkPage() {
  const queryClient = useQueryClient();
  const addToast = useUIStore((state) => state.addToast);
  const today = useMemo(() => localCalendarDate(), []);

  // Filters
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [search, setSearch] = useState("");
  const [dueFilter, setDueFilter] = useState<"all" | HomeworkDueState>("all");

  // Modal state (create or edit)
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<HomeworkItem | null>(null);
  const [formClassId, setFormClassId] = useState("");
  const [formSectionId, setFormSectionId] = useState("");
  const [formSubjectId, setFormSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignedDate, setAssignedDate] = useState(today);
  const [dueDate, setDueDate] = useState(() => shiftCalendarDate(today, 3));
  const [newFiles, setNewFiles] = useState<File[]>([]);

  // Manage attachments modal
  const [filesTargetId, setFilesTargetId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const extraFileRef = useRef<HTMLInputElement | null>(null);

  const optionsQuery = useQuery<OptionData>({
    queryKey: ["teacher", "homework", "options"],
    queryFn: async () => (await api.get("/portal/teacher/homework/options")).data,
  });

  const homeworkQuery = useQuery<{ data: HomeworkItem[] }>({
    queryKey: ["teacher", "homework", classId, sectionId, subjectId],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ limit: "50" });
      if (classId) params.set("classId", classId);
      if (sectionId) params.set("sectionId", sectionId);
      if (subjectId) params.set("subjectId", subjectId);
      return loadPages("/portal/teacher/homework", params, signal);
    },
    enabled: optionsQuery.isSuccess,
  });

  const options = optionsQuery.data;
  const filterSections = useMemo(
    () => (options?.sections ?? []).filter((item) => item.classId === classId),
    [options, classId],
  );
  const filterSubjects = useMemo(
    () => (options?.subjects ?? []).filter((item) => item.classIds.includes(classId)),
    [options, classId],
  );
  const formSections = useMemo(
    () => (options?.sections ?? []).filter((item) => item.classId === formClassId),
    [options, formClassId],
  );
  const formSubjects = useMemo(
    () => (options?.subjects ?? []).filter((item) => item.classIds.includes(formClassId)),
    [options, formClassId],
  );

  const allItems = useMemo(() => homeworkQuery.data?.data ?? [], [homeworkQuery.data?.data]);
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
      const sub = typeof item.subjectId === "object" ? item.subjectId?.name ?? "" : "";
      const cls = typeof item.classId === "object" ? item.classId?.displayName ?? "" : "";
      return `${item.title} ${item.description ?? ""} ${sub} ${cls}`.toLowerCase().includes(q);
    });
  }, [allItems, search, dueFilter, today]);

  const openCreate = () => {
    setEditing(null);
    setFormClassId(classId || options?.classes[0]?._id || "");
    setFormSectionId(sectionId || "");
    setFormSubjectId(subjectId || "");
    setTitle("");
    setDescription("");
    setAssignedDate(today);
    setDueDate(shiftCalendarDate(today, 3));
    setNewFiles([]);
    setModalOpen(true);
  };

  const openEdit = (item: HomeworkItem) => {
    setEditing(item);
    setFormClassId(extractId(item.classId));
    setFormSectionId(extractId(item.sectionId));
    setFormSubjectId(extractId(item.subjectId));
    setTitle(item.title);
    setDescription(item.description ?? "");
    setAssignedDate(toDateInputValue(item.assignedDate));
    setDueDate(toDateInputValue(item.dueDate));
    setNewFiles([]);
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        title: title.trim(),
        description: description.trim() || undefined,
        classId: formClassId,
        sectionId: formSectionId || undefined,
        subjectId: formSubjectId,
        academicYearId: options!.academicYear._id,
        assignedDate,
        dueDate,
      };
      if (editing) {
        return (await api.patch(`/homework/${editing._id}`, payload)).data;
      }
      const res = await api.post("/portal/teacher/homework", payload);
      const created = res.data.homework;
      for (const file of newFiles) {
        const fd = new FormData();
        fd.append("file", file);
        await api.post(`/homework/${created._id}/attachments`, fd);
      }
      return res.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["teacher", "homework"] });
      setModalOpen(false);
      setEditing(null);
      setNewFiles([]);
      addToast(editing ? "Homework updated." : "Homework assigned successfully.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to save homework."), "error"),
  });

  const handleChooseFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []).filter((f) => f.size <= MAX_FILE_SIZE);
    e.target.value = "";
    setNewFiles((prev) => [...prev, ...picked].slice(0, MAX_FILES));
  };

  const uploadExtraFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!filesTarget) return;
    const picked = Array.from(e.target.files ?? []).filter((f) => f.size <= MAX_FILE_SIZE);
    e.target.value = "";
    if (!picked.length) return;
    setUploading(true);
    try {
      for (const file of picked) {
        const fd = new FormData();
        fd.append("file", file);
        await api.post(`/homework/${filesTarget._id}/attachments`, fd);
      }
      await queryClient.invalidateQueries({ queryKey: ["teacher", "homework"] });
      addToast(`Uploaded ${picked.length} attachment(s).`, "success");
    } catch (err) {
      addToast(getApiErrorMessage(err, "Unable to upload attachment."), "error");
    } finally {
      setUploading(false);
    }
  };

  const deleteAttachment = async (homeworkId: string, attachmentId: string) => {
    try {
      await api.delete(`/homework/${homeworkId}/attachments/${attachmentId}`);
      await queryClient.invalidateQueries({ queryKey: ["teacher", "homework"] });
      addToast("Attachment removed.", "success");
    } catch (err) {
      addToast(getApiErrorMessage(err, "Unable to delete attachment."), "error");
    }
  };

  if (optionsQuery.isLoading) {
    return <div className="h-48 animate-pulse rounded-2xl bg-slate-200" />;
  }
  if (optionsQuery.isError || !options) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="font-semibold text-rose-700">Unable to load your assigned homework options.</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => optionsQuery.refetch()}>
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-primary-950 px-6 py-7 text-white sm:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary-300">
              Teacher workspace · {options.academicYear.name}
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Homework</h1>
            <p className="mt-1 max-w-2xl text-sm text-primary-100/80">
              Assign, edit, and attach worksheets for classes and subjects connected to your teaching scope.
            </p>
          </div>
          <Button size="sm" onClick={openCreate} className="bg-primary-200 text-primary-950 hover:bg-white">
            <Plus className="mr-1.5 h-4 w-4" />
            Assign homework
          </Button>
        </div>
      </section>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total Assigned", value: summary.total, icon: ClipboardList, tone: "bg-slate-100 text-slate-700" },
          { label: "Due Soon / Today", value: summary.urgentCount, icon: CalendarClock, tone: "bg-amber-50 text-amber-700" },
          { label: "Past Due", value: summary.overdue, icon: AlertTriangle, tone: "bg-rose-50 text-rose-700" },
          { label: "With Files", value: summary.withAttachments, icon: Paperclip, tone: "bg-primary-50 text-primary-700" },
        ].map(({ label, value, icon: Icon, tone }) => (
          <Card key={label}>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
                <p className="mt-1.5 text-2xl font-bold text-slate-950">
                  <SpringNumber value={value} />
                </p>
              </div>
              <div className={cn("flex h-10 w-10 items-center justify-center rounded-xl", tone)}>
                <Icon className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters & Feed */}
      <Card>
        <CardHeader className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              aria-label="Search homework"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title or subject..."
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
              <option value="">All assigned classes</option>
              {options.classes.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.displayName}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by section"
              value={sectionId}
              onChange={(e) => setSectionId(e.target.value)}
              disabled={!classId}
            >
              <option value="">All sections</option>
              {filterSections.map((item) => (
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
              <option value="">All assigned subjects</option>
              {filterSubjects.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(["all", "due_today", "due_soon", "overdue", "upcoming"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setDueFilter(st)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-semibold capitalize transition",
                  dueFilter === st
                    ? "border-primary-600 bg-primary-600 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                )}
              >
                {st.replace(/_/g, " ")}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent>
          {homeworkQuery.isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : homeworkQuery.isError ? (
            <p className="py-8 text-center text-sm text-rose-700">
              Unable to load homework.{" "}
              <button className="font-semibold underline" type="button" onClick={() => homeworkQuery.refetch()}>
                Try again
              </button>
            </p>
          ) : filteredItems.length ? (
            <div className="space-y-3">
              {filteredItems.map((item) => {
                const state = classifyHomeworkDueState(item.dueDate, today);
                const clsName = typeof item.classId === "object" ? item.classId?.displayName ?? "Class" : "Class";
                const secName = typeof item.sectionId === "object" && item.sectionId?.name ? ` · ${item.sectionId.name}` : " · All sections";
                const subName = typeof item.subjectId === "object" ? item.subjectId?.name ?? "Subject" : "Subject";
                const fileCount = item.attachments?.length ?? 0;

                return (
                  <article
                    key={item._id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4 transition hover:border-slate-300 hover:bg-white"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <BookOpen className="h-4 w-4 shrink-0 text-primary-600" aria-hidden="true" />
                          <h2 className="font-bold text-slate-950">{item.title}</h2>
                          <Badge
                            variant={
                              state === "overdue"
                                ? "danger"
                                : state === "due_today"
                                  ? "warning"
                                  : state === "due_soon"
                                    ? "info"
                                    : "success"
                            }
                            className="capitalize"
                          >
                            {state.replace(/_/g, " ")}
                          </Badge>
                        </div>
                        {item.description && <p className="mt-2 text-sm text-slate-600">{item.description}</p>}
                        <p className="mt-2 text-xs text-slate-500">
                          {clsName}
                          {secName} · {subName} · Assigned {item.assignedDate} · Due {item.dueDate}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => setFilesTargetId(item._id)}>
                          <Paperclip className="mr-1 h-3.5 w-3.5" />
                          Files ({fileCount})
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => openEdit(item)}>
                          <Edit3 className="mr-1 h-3.5 w-3.5" />
                          Edit
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="py-12 text-center">
              <ClipboardList className="mx-auto h-9 w-9 text-slate-300" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-slate-800">No homework in this view</p>
              <p className="mt-1 text-xs text-slate-500">Create an assignment for one of your authorized classes.</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal: Assign / Edit Homework */}
      <Modal
        isOpen={modalOpen}
        onClose={() => !saveMutation.isPending && setModalOpen(false)}
        title={editing ? `Edit Homework — ${editing.title}` : "Assign Homework"}
        size="lg"
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Chapter 3 exercises"
            />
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
              {options.classes.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.displayName}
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
              {formSections.map((item) => (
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
              {formSubjects.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                </option>
              ))}
            </Select>
            <Input
              label="Assigned date"
              type="date"
              value={assignedDate}
              onChange={(e) => setAssignedDate(e.target.value)}
            />
            <Input
              label="Due date"
              type="date"
              value={dueDate}
              min={assignedDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>

          <div>
            <label className="label" htmlFor="teacher-hw-desc">
              Instructions (optional)
            </label>
            <textarea
              id="teacher-hw-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detailed questions, page numbers, or submission notes..."
              className="input h-auto py-2.5"
            />
          </div>

          {!editing && (
            <div className="border-t border-slate-100 pt-3">
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/50 py-4 text-xs font-semibold text-slate-600 hover:bg-slate-50">
                <Upload className="h-4 w-4 text-primary-600" />
                Attach worksheets or PDFs (max 5 MB each)
                <input type="file" multiple accept={ACCEPTED_FILES} className="sr-only" onChange={handleChooseFiles} />
              </label>
              {newFiles.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  {newFiles.map((f, idx) => (
                    <div
                      key={`${f.name}-${idx}`}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                    >
                      <span className="truncate font-semibold">
                        {f.name} ({formatFileSize(f.size)})
                      </span>
                      <button
                        type="button"
                        onClick={() => setNewFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-slate-700"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saveMutation.isPending}>
              Cancel
            </Button>
            <Button
              onClick={() => saveMutation.mutate()}
              loading={saveMutation.isPending}
              disabled={!title.trim() || !formClassId || !formSubjectId || !assignedDate || !dueDate || dueDate < assignedDate}
            >
              <Save className="mr-1.5 h-4 w-4" />
              {editing ? "Save Changes" : "Assign Homework"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal: Manage Attachments */}
      <Modal
        isOpen={filesTarget !== null}
        onClose={() => setFilesTargetId(null)}
        title={filesTarget ? `Attachments — ${filesTarget.title}` : "Attachments"}
        size="md"
      >
        {filesTarget && (
          <div className="space-y-4">
            {(filesTarget.attachments ?? []).length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-sm text-slate-500">
                No files attached yet.
              </p>
            ) : (
              <div className="space-y-2">
                {(filesTarget.attachments ?? []).map((att) => (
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
                        variant="ghost"
                        aria-label={`Delete ${att.name}`}
                        onClick={() => deleteAttachment(filesTarget._id, att._id)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t border-slate-100 pt-4">
              <input
                ref={extraFileRef}
                type="file"
                multiple
                accept={ACCEPTED_FILES}
                className="sr-only"
                onChange={uploadExtraFiles}
              />
              <Button
                size="sm"
                variant="outline"
                loading={uploading}
                className="w-full"
                onClick={() => extraFileRef.current?.click()}
              >
                <Download className="mr-1.5 h-4 w-4 rotate-180" />
                Upload Worksheets
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
