import { FormEvent, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  CheckCircle2,
  Kanban,
  List,
  Mail,
  Phone,
  Plus,
  Search,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Badge } from "../components/ui/Badge";
import { Modal } from "../components/ui/Modal";
import { SpringNumber } from "../components/motion/SpringNumber";
import api, { getApiErrorMessage } from "../lib/api";
import { useUIStore } from "../store/uiStore";
import { cn, formatDate, toDateInputValue } from "../utils";

const STAGES = [
  "enquiry",
  "contacted",
  "visit",
  "application",
  "documents",
  "assessment",
  "accepted",
  "converted",
  "rejected",
] as const;

type Stage = (typeof STAGES)[number];

const STAGE_META: Record<Stage, { label: string; badge: "default" | "info" | "warning" | "success" | "danger" }> = {
  enquiry: { label: "Enquiry", badge: "default" },
  contacted: { label: "Contacted", badge: "info" },
  visit: { label: "Campus Visit", badge: "info" },
  application: { label: "Application", badge: "warning" },
  documents: { label: "Documents", badge: "warning" },
  assessment: { label: "Assessment", badge: "warning" },
  accepted: { label: "Accepted", badge: "success" },
  converted: { label: "Converted", badge: "success" },
  rejected: { label: "Rejected", badge: "danger" },
};

const SOURCE_PRESETS = ["Walk-in", "Website", "Referral", "Phone Call", "Social Media", "Banner / Print"];

function listData(data: any): any[] {
  return [data?.data, data?.students, data?.results].find(Array.isArray) ?? [];
}

const emptyForm = {
  studentName: "",
  guardianName: "",
  phone: "",
  email: "",
  source: "",
  classId: "",
  followUpAt: "",
  notes: "",
};

export default function AdmissionEnquiriesPage() {
  const client = useQueryClient();
  const addToast = useUIStore((state) => state.addToast);

  const [viewMode, setViewMode] = useState<"board" | "list">("board");
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);

  // Convert to student modal
  const [convertTarget, setConvertTarget] = useState<any | null>(null);
  const [convertStudentId, setConvertStudentId] = useState("");

  // Edit notes / follow-up modal
  const [editTarget, setEditTarget] = useState<any | null>(null);
  const [editNotes, setEditNotes] = useState("");
  const [editFollowUp, setEditFollowUp] = useState("");

  const query = useQuery({
    queryKey: ["admissions", search, stageFilter],
    queryFn: async () =>
      (
        await api.get(
          `/admissions/enquiries?${new URLSearchParams({
            ...(search ? { search } : {}),
            ...(stageFilter ? { stage: stageFilter } : {}),
          }).toString()}`,
        )
      ).data,
  });

  const classesQuery = useQuery({
    queryKey: ["classes", "admission-options"],
    queryFn: async () => (await api.get("/academics/classes?limit=100")).data,
  });

  const studentsQuery = useQuery({
    queryKey: ["students", "admission-conversion-options"],
    queryFn: async () => (await api.get("/students?status=active&limit=100")).data,
  });

  const createMutation = useMutation({
    mutationFn: async (body: Record<string, unknown>) => (await api.post("/admissions/enquiries", body)).data,
    onSuccess: () => {
      setForm(emptyForm);
      setCreateOpen(false);
      void client.invalidateQueries({ queryKey: ["admissions"] });
      addToast("Admission enquiry added to pipeline.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to save admission enquiry."), "error"),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      (await api.patch(`/admissions/enquiries/${id}`, payload)).data,
    onSuccess: () => {
      setConvertTarget(null);
      setConvertStudentId("");
      setEditTarget(null);
      void client.invalidateQueries({ queryKey: ["admissions"] });
      addToast("Enquiry updated.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to update enquiry."), "error"),
  });

  const classes = listData(classesQuery.data);
  const students = listData(studentsQuery.data);
  const enquiries = useMemo(() => (Array.isArray(query.data) ? query.data : listData(query.data)), [query.data]);

  const metrics = useMemo(() => {
    const total = enquiries.length;
    const converted = enquiries.filter((e: any) => e.stage === "converted").length;
    const accepted = enquiries.filter((e: any) => e.stage === "accepted").length;
    const active = enquiries.filter((e: any) => e.stage !== "converted" && e.stage !== "rejected").length;
    const conversionRate = total ? Math.round((converted / total) * 100) : 0;
    return { total, converted, accepted, active, conversionRate };
  }, [enquiries]);

  const groupedByStage = useMemo(() => {
    const map = new Map<Stage, any[]>();
    for (const s of STAGES) map.set(s, []);
    for (const item of enquiries) {
      const key = (STAGES.includes(item.stage) ? item.stage : "enquiry") as Stage;
      map.get(key)!.push(item);
    }
    return map;
  }, [enquiries]);

  const handleCreateSubmit = (event: FormEvent) => {
    event.preventDefault();
    const payload: Record<string, unknown> = {
      studentName: form.studentName.trim(),
      guardianName: form.guardianName.trim(),
    };
    if (form.phone.trim()) payload.phone = form.phone.trim();
    if (form.email.trim()) payload.email = form.email.trim();
    if (form.source.trim()) payload.source = form.source.trim();
    if (form.classId) payload.classId = form.classId;
    if (form.followUpAt) payload.followUpAt = new Date(`${form.followUpAt}T09:00:00`).toISOString();
    if (form.notes.trim()) payload.notes = form.notes.trim();
    createMutation.mutate(payload);
  };

  const handleStageChange = (item: any, nextStage: Stage) => {
    if (nextStage === item.stage) return;
    if (nextStage === "converted") {
      setConvertTarget(item);
      setConvertStudentId("");
      return;
    }
    updateMutation.mutate({ id: item._id, payload: { stage: nextStage } });
  };

  const openDetailsEdit = (item: any) => {
    setEditTarget(item);
    setEditNotes(item.notes ?? "");
    setEditFollowUp(toDateInputValue(item.followUpAt));
  };

  const classMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of classes) m.set(c._id, c.displayName || c.name);
    return m;
  }, [classes]);

  const visibleBoardStages = stageFilter ? [stageFilter as Stage] : STAGES;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary-700">
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Admissions · Enquiry CRM Pipeline</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Enquiry pipeline</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Track prospective families from first enquiry through campus visits, documents, assessment, and verified
            student conversion.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setViewMode("board")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition",
                viewMode === "board" ? "bg-primary-600 text-white" : "text-slate-600 hover:bg-slate-100",
              )}
            >
              <Kanban className="h-3.5 w-3.5" />
              Pipeline
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition",
                viewMode === "list" ? "bg-primary-600 text-white" : "text-slate-600 hover:bg-slate-100",
              )}
            >
              <List className="h-3.5 w-3.5" />
              Directory
            </button>
          </div>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            New enquiry
          </Button>
        </div>
      </header>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total enquiries", value: metrics.total, note: "Matching current filter", icon: Users, tone: "bg-slate-100 text-slate-700" },
          { label: "Active pipeline", value: metrics.active, note: "Enquiry through accepted", icon: Sparkles, tone: "bg-sky-50 text-sky-700" },
          { label: "Accepted", value: metrics.accepted, note: "Ready for conversion", icon: CheckCircle2, tone: "bg-amber-50 text-amber-700" },
          { label: "Converted", value: metrics.converted, note: `${metrics.conversionRate}% conversion rate`, icon: UserCheck, tone: "bg-emerald-50 text-emerald-700" },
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
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="flex-1">
              <Input
                aria-label="Search enquiries"
                placeholder="Search student, guardian, or phone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftIcon={<Search className="h-4 w-4" />}
              />
            </div>
            <div className="w-full sm:w-56">
              <Select aria-label="Filter stage" value={stageFilter} onChange={(e) => setStageFilter(e.target.value)}>
                <option value="">All stages</option>
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {STAGE_META[s].label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setStageFilter("")}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold transition",
                !stageFilter
                  ? "border-primary-600 bg-primary-600 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
              )}
            >
              All ({enquiries.length})
            </button>
            {STAGES.map((s) => {
              const count = groupedByStage.get(s)?.length ?? 0;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStageFilter(stageFilter === s ? "" : s)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-semibold transition",
                    stageFilter === s
                      ? "border-primary-600 bg-primary-600 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                  )}
                >
                  {STAGE_META[s].label} ({count})
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Content */}
      {query.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      ) : !enquiries.length ? (
        <Card>
          <CardContent className="py-16 text-center">
            <UserPlus className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 font-semibold text-slate-900">No admission enquiries found</p>
            <p className="mt-1 text-sm text-slate-500">
              Start logging prospective families to manage follow-ups and conversions.
            </p>
            <Button className="mt-4" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Add First Enquiry
            </Button>
          </CardContent>
        </Card>
      ) : viewMode === "board" ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleBoardStages
            .filter((s) => (groupedByStage.get(s)?.length ?? 0) > 0 || Boolean(stageFilter))
            .map((stageKey) => {
              const items = groupedByStage.get(stageKey) ?? [];
              const meta = STAGE_META[stageKey];
              return (
                <Card key={stageKey} className="flex flex-col">
                  <CardHeader className="flex flex-row items-center justify-between py-3.5">
                    <div className="flex items-center gap-2">
                      <Badge variant={meta.badge}>{meta.label}</Badge>
                    </div>
                    <span className="text-xs font-bold text-slate-400">{items.length}</span>
                  </CardHeader>
                  <CardContent className="flex-1 space-y-3 p-4">
                    {items.map((item: any) => {
                      const targetClass =
                        typeof item.classId === "object"
                          ? item.classId?.displayName || item.classId?.name
                          : item.classId
                            ? classMap.get(item.classId)
                            : null;
                      return (
                        <div
                          key={item._id}
                          className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 transition hover:border-slate-300 hover:bg-white"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold text-slate-950">{item.studentName}</p>
                              <p className="truncate text-xs text-slate-600">Guardian: {item.guardianName}</p>
                            </div>
                            {targetClass && <Badge variant="secondary">{targetClass}</Badge>}
                          </div>

                          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                            {item.phone && (
                              <span className="inline-flex items-center gap-1">
                                <Phone className="h-3 w-3" />
                                {item.phone}
                              </span>
                            )}
                            {item.email && (
                              <span className="inline-flex items-center gap-1 truncate">
                                <Mail className="h-3 w-3" />
                                {item.email}
                              </span>
                            )}
                            {item.source && <span>Source: {item.source}</span>}
                            {item.followUpAt && (
                              <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                                <CalendarClock className="h-3 w-3" />
                                Follow-up {formatDate(item.followUpAt)}
                              </span>
                            )}
                          </div>

                          {item.notes && (
                            <p className="line-clamp-2 rounded-lg bg-white px-2.5 py-1.5 text-xs text-slate-600">
                              {item.notes}
                            </p>
                          )}

                          {item.convertedStudentId && (
                            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800">
                              Linked student:{" "}
                              {item.convertedStudentId.firstName
                                ? `${item.convertedStudentId.firstName} ${item.convertedStudentId.lastName ?? ""}`
                                : item.convertedStudentId.admissionNo || item.convertedStudentId._id}
                            </div>
                          )}

                          <div className="flex items-center gap-2 pt-1">
                            <select
                              aria-label={`Stage for ${item.studentName}`}
                              value={item.stage}
                              disabled={updateMutation.isPending || item.stage === "converted"}
                              onChange={(e) => handleStageChange(item, e.target.value as Stage)}
                              className="h-8 flex-1 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700"
                            >
                              {STAGES.map((s) => (
                                <option key={s} value={s}>
                                  {STAGE_META[s].label}
                                </option>
                              ))}
                            </select>
                            {item.stage !== "converted" && (
                              <Button size="sm" variant="ghost" className="min-h-8 px-2.5" onClick={() => openDetailsEdit(item)}>
                                Notes
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
              );
            })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-3">Applicant</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3">Source & Follow-up</th>
                    <th className="px-4 py-3">Stage</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {enquiries.map((item: any) => {
                    const meta = STAGE_META[(item.stage as Stage) || "enquiry"] ?? STAGE_META.enquiry;
                    return (
                      <tr key={item._id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <p className="text-sm font-semibold text-slate-900">{item.studentName}</p>
                          <p className="text-xs text-slate-500">Guardian: {item.guardianName}</p>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          <p>{item.phone || "—"}</p>
                          <p className="text-slate-400">{item.email || ""}</p>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          <p>{item.source || "Direct"}</p>
                          {item.followUpAt && (
                            <p className="font-medium text-amber-700">Follow-up {formatDate(item.followUpAt)}</p>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge variant={meta.badge}>{meta.label}</Badge>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <select
                              aria-label={`Change stage for ${item.studentName}`}
                              value={item.stage}
                              disabled={updateMutation.isPending || item.stage === "converted"}
                              onChange={(e) => handleStageChange(item, e.target.value as Stage)}
                              className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700"
                            >
                              {STAGES.map((s) => (
                                <option key={s} value={s}>
                                  {STAGE_META[s].label}
                                </option>
                              ))}
                            </select>
                            {item.stage !== "converted" && (
                              <Button size="sm" variant="outline" className="min-h-8 px-2.5" onClick={() => openDetailsEdit(item)}>
                                Notes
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
          </CardContent>
        </Card>
      )}

      {/* Modal: New Enquiry */}
      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="New Admission Enquiry" size="lg">
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              required
              label="Student Name"
              placeholder="Aarav Sharma"
              value={form.studentName}
              onChange={(e) => setForm({ ...form, studentName: e.target.value })}
            />
            <Input
              required
              label="Guardian Name"
              placeholder="Rajesh Sharma"
              value={form.guardianName}
              onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
            />
            <Input
              label="Phone"
              placeholder="+91 9876543210"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            <Input
              type="email"
              label="Email (optional)"
              placeholder="parent@example.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <Select
              label="Target Class (optional)"
              value={form.classId}
              onChange={(e) => setForm({ ...form, classId: e.target.value })}
            >
              <option value="">Select target class</option>
              {classes.map((item: any) => (
                <option key={item._id} value={item._id}>
                  {item.displayName || item.name}
                </option>
              ))}
            </Select>
            <Input
              type="date"
              label="Follow-up Date (optional)"
              value={form.followUpAt}
              onChange={(e) => setForm({ ...form, followUpAt: e.target.value })}
            />
          </div>

          <div>
            <Input
              label="Lead Source"
              placeholder="Walk-in, Website, Referral..."
              value={form.source}
              onChange={(e) => setForm({ ...form, source: e.target.value })}
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SOURCE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setForm({ ...form, source: preset })}
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition",
                    form.source === preset
                      ? "border-primary-600 bg-primary-50 text-primary-700"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                  )}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="label" htmlFor="enquiry-notes">
              Notes
            </label>
            <textarea
              id="enquiry-notes"
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Transport needs, previous school details, or parent questions..."
              className="input h-auto py-2.5"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={createMutation.isPending}>
              Add Enquiry
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Convert Enquiry to Existing Student */}
      <Modal
        isOpen={convertTarget !== null}
        onClose={() => setConvertTarget(null)}
        title="Convert Enquiry to Enrolled Student"
        size="md"
      >
        {convertTarget && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Link <strong>{convertTarget.studentName}</strong> to their newly admitted active student profile to
              complete conversion without creating duplicate records.
            </p>
            <Select
              label="Select Active Student Record"
              value={convertStudentId}
              onChange={(e) => setConvertStudentId(e.target.value)}
            >
              <option value="">Choose student...</option>
              {students.map((student: any) => (
                <option key={student._id} value={student._id}>
                  {student.firstName} {student.lastName}
                  {student.admissionNo ? ` (${student.admissionNo})` : ""}
                </option>
              ))}
            </Select>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <Button variant="secondary" onClick={() => setConvertTarget(null)}>
                Cancel
              </Button>
              <Button
                disabled={!convertStudentId}
                loading={updateMutation.isPending}
                onClick={() =>
                  updateMutation.mutate({
                    id: convertTarget._id,
                    payload: { stage: "converted", convertedStudentId: convertStudentId },
                  })
                }
              >
                Confirm Conversion
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Edit Notes & Follow-up */}
      <Modal
        isOpen={editTarget !== null}
        onClose={() => setEditTarget(null)}
        title={editTarget ? `Update Follow-up — ${editTarget.studentName}` : "Update Enquiry"}
        size="md"
      >
        {editTarget && (
          <div className="space-y-4">
            <Input
              type="date"
              label="Next Follow-up Date"
              value={editFollowUp}
              onChange={(e) => setEditFollowUp(e.target.value)}
            />
            <div>
              <label className="label" htmlFor="edit-enquiry-notes">
                Counselor Notes
              </label>
              <textarea
                id="edit-enquiry-notes"
                rows={4}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="input h-auto py-2.5"
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <Button variant="secondary" onClick={() => setEditTarget(null)}>
                Cancel
              </Button>
              <Button
                loading={updateMutation.isPending}
                onClick={() =>
                  updateMutation.mutate({
                    id: editTarget._id,
                    payload: {
                      notes: editNotes.trim(),
                      ...(editFollowUp ? { followUpAt: new Date(`${editFollowUp}T09:00:00`).toISOString() } : {}),
                    },
                  })
                }
              >
                Save Update
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
