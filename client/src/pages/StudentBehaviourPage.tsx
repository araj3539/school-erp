import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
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
import { cn, formatDate } from "../utils";

interface StudentOption {
  _id: string;
  firstName: string;
  lastName: string;
  admissionNo: string;
}

interface BehaviourRecord {
  _id: string;
  studentId: string | { _id: string; firstName?: string; lastName?: string; admissionNo?: string };
  kind: "incident" | "recognition";
  category: string;
  severity: "low" | "medium" | "high";
  occurredAt: string;
  description: string;
  actionTaken?: string;
  status: "open" | "resolved" | "dismissed";
  parentAcknowledgedAt?: string;
}

const INCIDENT_CATEGORIES = ["Conduct", "Attendance", "Homework", "Uniform", "Property", "Bullying / Safety"];
const RECOGNITION_CATEGORIES = ["Academic Excellence", "Leadership", "Sportsmanship", "Helping Peers", "Perfect Attendance"];

function extractId(val: string | { _id: string }): string {
  return typeof val === "string" ? val : val._id;
}

export default function StudentBehaviourPage() {
  const queryClient = useQueryClient();
  const addToast = useUIStore((state) => state.addToast);

  // Filters
  const [filterStudentId, setFilterStudentId] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | "incident" | "recognition">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "resolved" | "dismissed">("all");
  const [search, setSearch] = useState("");

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [studentId, setStudentId] = useState("");
  const [kind, setKind] = useState<"incident" | "recognition">("incident");
  const [category, setCategory] = useState("");
  const [severity, setSeverity] = useState<"low" | "medium" | "high">("low");
  const [description, setDescription] = useState("");
  const [actionTaken, setActionTaken] = useState("");

  // Resolve / Update modal
  const [resolveTarget, setResolveTarget] = useState<BehaviourRecord | null>(null);
  const [resolveStatus, setResolveStatus] = useState<"resolved" | "dismissed">("resolved");
  const [resolveActionTaken, setResolveActionTaken] = useState("");

  const studentsQuery = useQuery({
    queryKey: ["behaviour", "students"],
    queryFn: async () => (await api.get("/students?status=active&limit=100")).data,
  });

  const recordsQuery = useQuery({
    queryKey: ["behaviour", "list", filterStudentId, kindFilter, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: "100" });
      if (filterStudentId) params.set("studentId", filterStudentId);
      if (kindFilter !== "all") params.set("kind", kindFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);
      return (await api.get(`/behaviour?${params.toString()}`)).data as BehaviourRecord[];
    },
  });

  const students = useMemo(
    () => (studentsQuery.data?.students ?? studentsQuery.data?.data ?? []) as StudentOption[],
    [studentsQuery.data],
  );
  const studentMap = useMemo(() => {
    const m = new Map<string, StudentOption>();
    for (const s of students) m.set(s._id, s);
    return m;
  }, [students]);

  const records = recordsQuery.data ?? [];

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter((r) => {
      const s = studentMap.get(extractId(r.studentId));
      const studentLabel = s ? `${s.firstName} ${s.lastName} ${s.admissionNo}`.toLowerCase() : "";
      return (
        studentLabel.includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        (r.actionTaken ?? "").toLowerCase().includes(q)
      );
    });
  }, [records, search, studentMap]);

  const stats = useMemo(() => {
    const total = records.length;
    const openIncidents = records.filter((r) => r.kind === "incident" && r.status === "open").length;
    const resolved = records.filter((r) => r.status === "resolved").length;
    const recognitions = records.filter((r) => r.kind === "recognition").length;
    return { total, openIncidents, resolved, recognitions };
  }, [records]);

  const createMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post("/behaviour", {
          studentId,
          kind,
          category: category.trim(),
          severity,
          occurredAt: new Date().toISOString(),
          description: description.trim(),
          ...(actionTaken.trim() ? { actionTaken: actionTaken.trim() } : {}),
        })
      ).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["behaviour"] });
      setCreateOpen(false);
      setCategory("");
      setDescription("");
      setActionTaken("");
      addToast(kind === "recognition" ? "Positive recognition recorded." : "Behaviour incident logged.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to save behaviour record."), "error"),
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      status,
      actionTaken: notes,
    }: {
      id: string;
      status: "resolved" | "dismissed";
      actionTaken?: string;
    }) =>
      (
        await api.patch(`/behaviour/${id}`, {
          status,
          ...(notes?.trim() ? { actionTaken: notes.trim() } : {}),
        })
      ).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["behaviour"] });
      setResolveTarget(null);
      setResolveActionTaken("");
      addToast("Behaviour record updated.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Unable to update behaviour record."), "error"),
  });

  const categoryPresets = kind === "incident" ? INCIDENT_CATEGORIES : RECOGNITION_CATEGORIES;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary-700">
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Student Conduct · Behaviour & Recognition</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            Behaviour & Discipline
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Document conduct incidents, celebrate positive student recognitions, track follow-up actions, and monitor
            parent acknowledgments.
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="mr-1.5 h-4 w-4" />
          Log Entry
        </Button>
      </header>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total Records", value: stats.total, note: "Matching active filters", icon: ShieldAlert, tone: "bg-slate-100 text-slate-700" },
          { label: "Open Incidents", value: stats.openIncidents, note: "Requires follow-up", icon: AlertTriangle, tone: "bg-rose-50 text-rose-700" },
          { label: "Resolved", value: stats.resolved, note: "Action completed", icon: ShieldCheck, tone: "bg-emerald-50 text-emerald-700" },
          { label: "Recognitions", value: stats.recognitions, note: "Positive commendations", icon: Award, tone: "bg-amber-50 text-amber-700" },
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
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            aria-label="Search behaviour records"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student, category, or note..."
            leftIcon={<Search className="h-4 w-4" />}
          />
          <Select
            aria-label="Filter by student"
            value={filterStudentId}
            onChange={(e) => setFilterStudentId(e.target.value)}
          >
            <option value="">All students</option>
            {students.map((s) => (
              <option key={s._id} value={s._id}>
                {s.firstName} {s.lastName} · {s.admissionNo}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter by kind"
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as any)}
          >
            <option value="all">All types</option>
            <option value="incident">Incidents only</option>
            <option value="recognition">Recognitions only</option>
          </Select>
          <Select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
          >
            <option value="all">All statuses</option>
            <option value="open">Open</option>
            <option value="resolved">Resolved</option>
            <option value="dismissed">Dismissed</option>
          </Select>
        </CardContent>
      </Card>

      {/* Register Feed */}
      <Card>
        <CardHeader>
          <h2 className="text-base font-bold text-slate-950">Behaviour Log ({filteredRecords.length})</h2>
          <p className="text-xs text-slate-500">All entries are school-scoped and linked to student risk signals.</p>
        </CardHeader>
        <CardContent>
          {recordsQuery.isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : !filteredRecords.length ? (
            <div className="py-12 text-center">
              <Sparkles className="mx-auto h-9 w-9 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-900">No behaviour records match these filters</p>
              <Button className="mt-4" size="sm" variant="outline" onClick={() => setCreateOpen(true)}>
                Log New Entry
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRecords.map((record) => {
                const sObj =
                  typeof record.studentId === "object"
                    ? record.studentId
                    : studentMap.get(record.studentId);
                const studentLabel = sObj
                  ? `${sObj.firstName ?? ""} ${sObj.lastName ?? ""}`.trim()
                  : "Student";
                const isIncident = record.kind === "incident";
                return (
                  <article
                    key={record._id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4 transition hover:border-slate-300 hover:bg-white"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={isIncident ? "danger" : "success"}>
                            {isIncident ? "Incident" : "Recognition"}
                          </Badge>
                          <span className="text-sm font-bold text-slate-950">{record.category}</span>
                          <Badge
                            variant={
                              record.severity === "high"
                                ? "danger"
                                : record.severity === "medium"
                                  ? "warning"
                                  : "secondary"
                            }
                          >
                            {record.severity} severity
                          </Badge>
                          <Badge
                            variant={
                              record.status === "resolved"
                                ? "success"
                                : record.status === "dismissed"
                                  ? "secondary"
                                  : "warning"
                            }
                          >
                            {record.status}
                          </Badge>
                        </div>
                        <p className="text-xs font-semibold text-slate-700">
                          {studentLabel}
                          {sObj?.admissionNo ? ` (${sObj.admissionNo})` : ""} · {formatDate(record.occurredAt)}
                        </p>
                      </div>

                      {record.status === "open" && (
                        <div className="flex shrink-0 flex-wrap gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setResolveTarget(record);
                              setResolveStatus("resolved");
                              setResolveActionTaken(record.actionTaken ?? "");
                            }}
                          >
                            <CheckCircle2 className="mr-1 h-3.5 w-3.5 text-emerald-600" />
                            Resolve
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setResolveTarget(record);
                              setResolveStatus("dismissed");
                              setResolveActionTaken(record.actionTaken ?? "");
                            }}
                          >
                            <XCircle className="mr-1 h-3.5 w-3.5 text-slate-500" />
                            Dismiss
                          </Button>
                        </div>
                      )}
                    </div>

                    <p className="mt-2.5 text-sm leading-6 text-slate-700">{record.description}</p>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                      <span>
                        {record.actionTaken ? (
                          <>
                            <strong className="text-slate-700">Action taken:</strong> {record.actionTaken}
                          </>
                        ) : (
                          "No follow-up action recorded yet"
                        )}
                      </span>
                      {record.parentAcknowledgedAt ? (
                        <Badge variant="info">Parent acknowledged {formatDate(record.parentAcknowledgedAt)}</Badge>
                      ) : (
                        <span className="text-[11px] text-slate-400">Pending parent view</span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal: Record Behaviour */}
      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Record Behaviour or Recognition" size="lg">
        <div className="space-y-4">
          <Select label="Student" value={studentId} onChange={(e) => setStudentId(e.target.value)}>
            <option value="">Select student...</option>
            {students.map((s) => (
              <option key={s._id} value={s._id}>
                {s.firstName} {s.lastName} · {s.admissionNo}
              </option>
            ))}
          </Select>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className="label">Entry Type</span>
              <div className="grid grid-cols-2 gap-2">
                {(["incident", "recognition"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKind(k)}
                    className={cn(
                      "rounded-xl border px-3 py-2.5 text-xs font-bold capitalize transition",
                      kind === k
                        ? k === "incident"
                          ? "border-rose-600 bg-rose-600 text-white"
                          : "border-emerald-600 bg-emerald-600 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                    )}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="label">Severity / Weight</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(["low", "medium", "high"] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setSeverity(lvl)}
                    className={cn(
                      "rounded-xl border px-2 py-2.5 text-xs font-bold capitalize transition",
                      severity === lvl
                        ? "border-primary-600 bg-primary-600 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                    )}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <Input
              label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g. Conduct, Academic Excellence, Attendance"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {categoryPresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCategory(preset)}
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition",
                    category === preset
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
            <label className="label" htmlFor="behaviour-description">
              Description
            </label>
            <textarea
              id="behaviour-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what happened objectively..."
              className="input h-auto py-2.5"
            />
          </div>

          <div>
            <label className="label" htmlFor="behaviour-action">
              Action Taken (optional)
            </label>
            <textarea
              id="behaviour-action"
              rows={2}
              value={actionTaken}
              onChange={(e) => setActionTaken(e.target.value)}
              placeholder="Counseling note, guardian call, or award certificate..."
              className="input h-auto py-2.5"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={createMutation.isPending}
              disabled={!studentId || category.trim().length < 2 || description.trim().length < 2}
              onClick={() => createMutation.mutate()}
            >
              Save Record
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal: Resolve / Dismiss */}
      <Modal
        isOpen={resolveTarget !== null}
        onClose={() => setResolveTarget(null)}
        title={resolveStatus === "resolved" ? "Resolve Behaviour Record" : "Dismiss Behaviour Record"}
        size="md"
      >
        {resolveTarget && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Update status for <strong>{resolveTarget.category}</strong> to{" "}
              <strong className="capitalize">{resolveStatus}</strong>.
            </p>
            <div>
              <label className="label" htmlFor="resolve-action-notes">
                Closing Action / Resolution Notes (optional)
              </label>
              <textarea
                id="resolve-action-notes"
                rows={3}
                value={resolveActionTaken}
                onChange={(e) => setResolveActionTaken(e.target.value)}
                placeholder="Document outcome or guardian conversation..."
                className="input h-auto py-2.5"
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <Button variant="secondary" onClick={() => setResolveTarget(null)}>
                Cancel
              </Button>
              <Button
                loading={updateMutation.isPending}
                onClick={() =>
                  updateMutation.mutate({
                    id: resolveTarget._id,
                    status: resolveStatus,
                    actionTaken: resolveActionTaken,
                  })
                }
              >
                Confirm {resolveStatus === "resolved" ? "Resolution" : "Dismissal"}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
