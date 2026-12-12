import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Download,
  FileSpreadsheet,
  Layers,
  RefreshCw,
  Scale,
  Send,
  ShieldCheck,
  Tag,
  Upload,
  WalletCards,
  XCircle,
} from "lucide-react";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Table } from "../components/ui/Table";
import { Badge } from "../components/ui/Badge";
import { Modal } from "../components/ui/Modal";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/Tabs";
import { FeeHeadsModal, type FeeHeadRecord } from "../components/fees/FeeHeadsModal";
import {
  extractApiError,
  parseBankStatementInput,
  summarizePolicyProposal,
} from "../components/fees/feeOperationsHelpers";
import api from "../lib/api";
import { useAuth } from "../hooks";
import { useUIStore } from "../store/uiStore";
import { cn, formatCurrency, formatDate } from "../utils";

type Filters = {
  classId: string;
  feeHeadId: string;
  academicYear: string;
  asOf: string;
  startDate: string;
  endDate: string;
  agingBucket: string;
};

const emptyFilters: Filters = {
  classId: "",
  feeHeadId: "",
  academicYear: "",
  asOf: "",
  startDate: "",
  endDate: "",
  agingBucket: "",
};

const qs = (values: Record<string, string | undefined>) => {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([k, v]) => {
    if (v) params.set(k, v);
  });
  return params.toString();
};

const formatLabel = (value: string) => value?.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) || "-";

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label?: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="block min-w-[150px] flex-1">
      {label && <span className="label">{label}</span>}
      <select className="input cursor-pointer" value={value} onChange={onChange}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function FeeOperationsPage() {
  const qc = useQueryClient();
  const { hasPermission } = useAuth();
  const addToast = useUIStore((state) => state.addToast);

  const canWriteFees = hasPermission("fees:write");
  const canWritePayments = hasPermission("payments:write");
  const canReadReports = hasPermission("reports:read");

  const [tab, setTab] = useState("defaulters");
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [page, setPage] = useState(1);
  const [selectedStudents, setSelectedStudents] = useState<string[]>([]);
  const [reminderKind, setReminderKind] = useState<"overdue" | "due">("overdue");
  const [reminderMessage, setReminderMessage] = useState("");
  const [message, setMessage] = useState("");

  const [headsModalOpen, setHeadsModalOpen] = useState(false);
  const [policyId, setPolicyId] = useState("");
  const [draft, setDraft] = useState<any>(null);
  const [bankInput, setBankInput] = useState("");
  const [bankStatusFilter, setBankStatusFilter] = useState("");
  const [generation, setGeneration] = useState<any>(null);

  const [rejectTarget, setRejectTarget] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("Rejected during maker-checker review");

  const classes = useQuery({
    queryKey: ["fo", "classes"],
    queryFn: async () => (await api.get("/academics/classes")).data?.data ?? [],
  });
  const years = useQuery({
    queryKey: ["fo", "years"],
    queryFn: async () => (await api.get("/academic-years")).data?.data ?? [],
  });
  const heads = useQuery({
    queryKey: ["fo", "heads"],
    queryFn: async () => ((await api.get("/fees/heads")).data?.data ?? []) as FeeHeadRecord[],
  });
  const structures = useQuery({
    queryKey: ["fo", "structures"],
    queryFn: async () => (await api.get("/fees/structures")).data?.data ?? [],
  });

  const defaulters = useQuery({
    queryKey: ["fo", "def", page, filters],
    enabled: canReadReports,
    queryFn: async () =>
      (await api.get(`/reports/fee-defaulters?${qs({ page: String(page), limit: "25", ...filters })}`)).data,
  });

  const ledger = useQuery({
    queryKey: ["fo", "ledger", filters],
    enabled: canReadReports && tab === "ledger",
    queryFn: async () => (await api.get(`/reports/fee-ledger?${qs(filters)}`)).data,
  });

  const recExceptions = useQuery({
    queryKey: ["fo", "rec", page, filters.startDate, filters.endDate],
    enabled: canReadReports && tab === "reconciliation",
    queryFn: async () =>
      (
        await api.get(
          `/reports/reconciliation-exceptions?${qs({
            page: String(page),
            limit: "25",
            startDate: filters.startDate,
            endDate: filters.endDate,
          })}`,
        )
      ).data,
  });

  const ledgerAudit = useQuery({
    queryKey: ["fo", "ledger-audit", filters.startDate, filters.endDate],
    enabled: canReadReports,
    queryFn: async () => {
      const startIso = filters.startDate ? new Date(`${filters.startDate}T00:00:00.000Z`).toISOString() : undefined;
      const endIso = filters.endDate ? new Date(`${filters.endDate}T23:59:59.999Z`).toISOString() : undefined;
      return (await api.get(`/fees/reports/reconciliation?${qs({ startDate: startIso, endDate: endIso })}`)).data;
    },
  });

  const bank = useQuery({
    queryKey: ["fo", "bank", bankStatusFilter],
    queryFn: async () =>
      (
        await api.get(
          `/fees/payments/reconciliation/bank?${qs({
            page: "1",
            limit: "100",
            status: bankStatusFilter || undefined,
          })}`,
        )
      ).data,
  });

  const approvals = useQuery({
    queryKey: ["fo", "approvals"],
    queryFn: async () => (await api.get("/fees/structures/approvals?status=pending")).data,
  });

  const feeHeadNameMap = useMemo(
    () => new Map((heads.data || []).map((h) => [h._id, `${h.name}${h.code ? ` (${h.code})` : ""}`])),
    [heads.data],
  );

  const parsedBank = useMemo(() => parseBankStatementInput(bankInput), [bankInput]);

  const remindMutation = useMutation({
    mutationFn: () =>
      api.post("/notifications/fee-reminders", {
        studentIds: selectedStudents,
        kind: reminderKind,
        ...(reminderMessage.trim() ? { message: reminderMessage.trim() } : {}),
      }),
    onSuccess: (res) => {
      const msg = `${res.data?.queued ?? 0} ${reminderKind} reminder notification(s) queued.`;
      setMessage(msg);
      addToast(msg, "success");
      setSelectedStudents([]);
      setReminderMessage("");
    },
    onError: (err) => setMessage(extractApiError(err, "Unable to send fee reminders.")),
  });

  const importBankMutation = useMutation({
    mutationFn: () => api.post("/fees/payments/reconciliation/import", { transactions: parsedBank.rows }),
    onSuccess: (res) => {
      const s = res.data?.summary || {};
      const msg = `Imported ${s.imported ?? 0} txns · auto-verified ${s.autoVerified ?? 0} · unmatched ${s.unmatched ?? 0} · ambiguous ${s.ambiguous ?? 0}.`;
      setMessage(msg);
      addToast(msg, "success");
      setBankInput("");
      void qc.invalidateQueries({ queryKey: ["fo", "bank"] });
      void qc.invalidateQueries({ queryKey: ["fo", "ledger-audit"] });
    },
    onError: (err) => setMessage(extractApiError(err, "Bank import failed.")),
  });

  const resolveBankMutation = useMutation({
    mutationFn: (payload: { id: string; orderId: string }) =>
      api.post(`/fees/payments/reconciliation/bank/${payload.id}/resolve`, { orderId: payload.orderId }),
    onSuccess: () => {
      setMessage("Bank transaction matched and UPI payment order settled.");
      addToast("Bank transaction settled.", "success");
      void qc.invalidateQueries({ queryKey: ["fo", "bank"] });
      void qc.invalidateQueries({ queryKey: ["fo", "ledger-audit"] });
    },
    onError: (err) => setMessage(extractApiError(err, "Unable to resolve bank transaction.")),
  });

  const ignoreBankMutation = useMutation({
    mutationFn: (id: string) => api.post(`/fees/payments/reconciliation/bank/${id}/ignore`),
    onSuccess: () => {
      setMessage("Bank transaction marked as ignored.");
      void qc.invalidateQueries({ queryKey: ["fo", "bank"] });
    },
    onError: (err) => setMessage(extractApiError(err, "Unable to ignore transaction.")),
  });

  const policy = useMemo(
    () => (structures.data || []).find((s: any) => s._id === policyId),
    [structures.data, policyId],
  );

  const openPolicy = (s: any) => {
    setPolicyId(s._id);
    setDraft({
      feeType: s.feeType || "",
      feeHeadId: s.feeHeadId?._id || s.feeHeadId || "",
      amount: s.amount || 0,
      dueDate: s.dueDate ? String(s.dueDate).slice(0, 10) : "",
      status: s.status || "draft",
      concessionPercent: s.concessionPercent || 0,
      concessionAmount: s.concessionAmount || 0,
      concessionRules: s.concessionRules || [],
      lateFeePolicy: s.lateFeePolicy || {
        enabled: false,
        graceDays: 0,
        valueType: "fixed",
        value: 0,
        maxAmount: 0,
      },
      installments: s.installments || [],
    });
  };

  const requestPolicyMutation = useMutation({
    mutationFn: () =>
      api.post(`/fees/structures/${policyId}/approvals`, {
        proposedChanges: {
          ...draft,
          dueDate: draft.dueDate ? new Date(`${draft.dueDate}T00:00:00.000Z`).toISOString() : undefined,
          classId: policy?.classId?._id || policy?.classId,
          academicYear: policy?.academicYear?._id || policy?.academicYear,
        },
      }),
    onSuccess: () => {
      setMessage("Policy change submitted for maker-checker approval.");
      addToast("Submitted for approval.", "success");
      setDraft(null);
      void qc.invalidateQueries({ queryKey: ["fo", "approvals"] });
    },
    onError: (err) => setMessage(extractApiError(err, "Unable to submit policy proposal.")),
  });

  const reviewPolicyMutation = useMutation({
    mutationFn: (payload: { id: string; approved: boolean; reason?: string }) =>
      api.post(`/fees/structures/approvals/${payload.id}/review`, {
        approved: payload.approved,
        ...(payload.approved ? {} : { reason: payload.reason?.trim() || "Rejected by reviewer" }),
      }),
    onSuccess: (_, vars) => {
      setMessage(vars.approved ? "Policy proposal approved and applied." : "Policy proposal rejected.");
      setRejectTarget(null);
      void qc.invalidateQueries({ queryKey: ["fo", "approvals"] });
      void qc.invalidateQueries({ queryKey: ["fo", "structures"] });
    },
    onError: (err) => setMessage(extractApiError(err, "Unable to review approval.")),
  });

  const previewGenMutation = useMutation({
    mutationFn: () =>
      api.post("/fees/generate/preview", { classId: filters.classId, academicYear: filters.academicYear }),
    onSuccess: (res) => setGeneration(res.data.preview),
    onError: (err) => setMessage(extractApiError(err, "Generation preview failed.")),
  });

  const generateMutation = useMutation({
    mutationFn: () =>
      api.post("/fees/generate/itemized", { classId: filters.classId, academicYear: filters.academicYear }),
    onSuccess: (res) => {
      const msg = `Generated ${res.data?.generated?.fees ?? 0} fees and ${res.data?.generated?.items ?? 0} itemized fee items.`;
      setMessage(msg);
      addToast(msg, "success");
      setGeneration(null);
      void qc.invalidateQueries({ queryKey: ["fo"] });
    },
    onError: (err) => setMessage(extractApiError(err, "Itemized generation failed.")),
  });

  const setFilter = (key: keyof Filters, val: string) => {
    setFilters((prev) => ({ ...prev, [key]: val }));
    setPage(1);
  };

  async function handleExport(type: string) {
    try {
      const response = await api.get(
        `/reports/export?${qs({ type, format: "excel", ...filters, page: String(page), limit: "100" })}`,
        { responseType: "blob" },
      );
      const blob = new Blob([response.data]);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${type}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
      addToast(`Downloaded ${type} report.`, "success");
    } catch (err) {
      setMessage(extractApiError(err, "Report export failed."));
    }
  }

  function handleBankFileUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setBankInput(reader.result);
    };
    reader.readAsText(file);
    event.target.value = "";
  }

  const defRows = defaulters.data?.data ?? [];
  const defPagination = defaulters.data?.pagination ?? { page: 1, total: 0, totalPages: 1 };
  const ledgerRows = ledger.data?.byHead ?? [];
  const ledgerTotals = ledger.data?.totals;
  const recRows = recExceptions.data?.data ?? [];
  const bankRows = bank.data?.data ?? [];
  const pendingApprovals = approvals.data?.data ?? [];
  const auditSummary = ledgerAudit.data;

  const visibleStudentIds = useMemo(
    () => Array.from(new Set<string>(defRows.map((r: any) => String(r.studentId)).filter(Boolean))),
    [defRows],
  );
  const allVisibleSelected =
    visibleStudentIds.length > 0 && visibleStudentIds.every((id) => selectedStudents.includes(id));

  function toggleStudent(id: string) {
    setSelectedStudents((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleSelectAllVisible() {
    if (allVisibleSelected) {
      setSelectedStudents((prev) => prev.filter((id) => !visibleStudentIds.includes(id)));
    } else {
      setSelectedStudents((prev) => Array.from(new Set([...prev, ...visibleStudentIds])));
    }
  }

  const refreshAll = () => {
    void defaulters.refetch();
    void ledger.refetch();
    void recExceptions.refetch();
    void ledgerAudit.refetch();
    void bank.refetch();
    void approvals.refetch();
  };

  return (
    <div className="space-y-6 pb-8">
      <section className="rounded-3xl bg-primary-950 px-6 py-6 text-white sm:px-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-sky-300">
              <WalletCards className="h-3.5 w-3.5" />
              Financial Operations Center
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Collections control center</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300">
              Monitor overdue FeeItems, reconcile bank UTRs, audit payment-to-allocation integrity, govern policy approvals, and generate itemized student dues.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="border-white/20 bg-white/10 text-white hover:bg-white/20"
              onClick={() => setHeadsModalOpen(true)}
            >
              <Tag className="mr-1.5 h-3.5 w-3.5" />
              Fee heads ({heads.data?.length ?? 0})
            </Button>
            <Link to="/payment-allocation">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-white/20 bg-white/10 text-white hover:bg-white/20"
              >
                <CreditCard className="mr-1.5 h-3.5 w-3.5" />
                Manual allocation
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Button>
            </Link>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="border-white/20 bg-white/10 text-white hover:bg-white/20"
              onClick={refreshAll}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
            <p className="text-xs text-slate-400">Overdue records</p>
            <p className="mt-1 text-xl font-semibold">{defPagination.total ?? defRows.length}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
            <p className="text-xs text-slate-400">Bank queue</p>
            <p className="mt-1 text-xl font-semibold">
              {bankRows.filter((b: any) => b.status === "unmatched" || b.status === "ambiguous").length} pending
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
            <p className="text-xs text-slate-400">Policy approvals</p>
            <p className="mt-1 text-xl font-semibold">{pendingApprovals.length} queued</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
            <p className="text-xs text-slate-400">Ledger audit</p>
            <p
              className={cn(
                "mt-1 text-xl font-semibold",
                auditSummary?.ledger?.reconciled === false ? "text-amber-300" : "text-emerald-300",
              )}
            >
              {auditSummary ? (auditSummary.ledger?.reconciled ? "Reconciled" : "Variance") : "—"}
            </p>
          </div>
        </div>
      </section>

      {message && (
        <div
          role="status"
          className="flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900"
        >
          <span>{message}</span>
          <button type="button" onClick={() => setMessage("")} className="ml-4 text-xs font-semibold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
          <SelectField
            label="Class"
            value={filters.classId}
            onChange={(e) => setFilter("classId", e.target.value)}
            options={[
              { value: "", label: "All classes" },
              ...(classes.data || []).map((c: any) => ({ value: c._id, label: c.displayName || c.name })),
            ]}
          />
          <SelectField
            label="Fee head"
            value={filters.feeHeadId}
            onChange={(e) => setFilter("feeHeadId", e.target.value)}
            options={[
              { value: "", label: "All fee heads" },
              ...(heads.data || []).map((h) => ({ value: h._id, label: `${h.name}${h.code ? ` (${h.code})` : ""}` })),
            ]}
          />
          <SelectField
            label="Academic year"
            value={filters.academicYear}
            onChange={(e) => setFilter("academicYear", e.target.value)}
            options={[
              { value: "", label: "All years" },
              ...(years.data || []).map((y: any) => ({ value: y._id, label: y.name })),
            ]}
          />
          <Input
            label="Start date"
            type="date"
            value={filters.startDate}
            onChange={(e) => setFilter("startDate", e.target.value)}
          />
          <Input
            label="End date"
            type="date"
            value={filters.endDate}
            onChange={(e) => setFilter("endDate", e.target.value)}
          />
          <Button
            type="button"
            variant="outline"
            className="self-end"
            onClick={() => {
              setFilters(emptyFilters);
              setPage(1);
            }}
          >
            Clear filters
          </Button>
        </CardContent>
      </Card>

      <Tabs
        value={tab}
        onValueChange={(next) => {
          setTab(next);
          setPage(1);
          setSelectedStudents([]);
        }}
      >
        <TabsList className="grid h-auto w-full grid-cols-2 lg:grid-cols-6">
          <TabsTrigger value="defaulters">Defaulters</TabsTrigger>
          <TabsTrigger value="ledger">Ledger</TabsTrigger>
          <TabsTrigger value="reconciliation">Audit &amp; exceptions</TabsTrigger>
          <TabsTrigger value="bank">Bank queue</TabsTrigger>
          <TabsTrigger value="policies">Policies</TabsTrigger>
          <TabsTrigger value="approvals">
            Approvals{pendingApprovals.length > 0 ? ` (${pendingApprovals.length})` : ""}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="defaulters" className="mt-4">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Overdue queue</h2>
                  <p className="text-sm text-slate-500">
                    Authoritative FeeItem balances and aging buckets with bulk notice reminders.
                  </p>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <SelectField
                    label="Aging"
                    value={filters.agingBucket}
                    onChange={(e) => setFilter("agingBucket", e.target.value)}
                    options={[
                      { value: "", label: "All buckets" },
                      { value: "1-30", label: "1–30 days" },
                      { value: "31-60", label: "31–60 days" },
                      { value: "61-90", label: "61–90 days" },
                      { value: "91+", label: "91+ days" },
                    ]}
                  />
                  <Input
                    label="As of"
                    type="date"
                    value={filters.asOf}
                    onChange={(e) => setFilter("asOf", e.target.value)}
                    containerClassName="w-auto"
                  />
                  <Button type="button" variant="outline" onClick={() => handleExport("fee-defaulters")}>
                    <Download className="mr-1.5 h-4 w-4" />
                    Export
                  </Button>
                </div>
              </div>

              {selectedStudents.length > 0 && (
                <div className="mt-4 flex flex-wrap items-end gap-3 rounded-xl border border-primary-200 bg-primary-50/70 p-3">
                  <div className="w-36">
                    <SelectField
                      label="Reminder type"
                      value={reminderKind}
                      onChange={(e) => setReminderKind(e.target.value as "overdue" | "due")}
                      options={[
                        { value: "overdue", label: "Overdue notice" },
                        { value: "due", label: "Due reminder" },
                      ]}
                    />
                  </div>
                  <Input
                    label="Optional note to parents"
                    placeholder="Please clear pending tuition dues this week."
                    value={reminderMessage}
                    onChange={(e) => setReminderMessage(e.target.value)}
                    containerClassName="min-w-[240px] flex-1"
                  />
                  <Button
                    type="button"
                    onClick={() => remindMutation.mutate()}
                    disabled={remindMutation.isPending}
                  >
                    <Send className="mr-1.5 h-4 w-4" />
                    Send to {selectedStudents.length} student{selectedStudents.length === 1 ? "" : "s"}
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              {defaulters.isError ? (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  {extractApiError(defaulters.error, "Unable to load defaulters.")}
                </div>
              ) : (
                <Table
                  data={defRows}
                  isLoading={defaulters.isLoading}
                  keyExtractor={(r: any) => r._id}
                  emptyMessage="No outstanding defaulters match the selected filters."
                  columns={[
                    {
                      key: "select",
                      header: "Select",
                      render: (r: any) => (
                        <input
                          type="checkbox"
                          aria-label={`Select ${r.student?.firstName || "student"}`}
                          checked={selectedStudents.includes(String(r.studentId))}
                          onChange={() => toggleStudent(String(r.studentId))}
                          className="h-4 w-4 rounded border-slate-300"
                        />
                      ),
                    },
                    {
                      key: "student",
                      header: "Student",
                      render: (r: any) => (
                        <div>
                          <p className="font-semibold text-slate-900">
                            {r.student?.firstName} {r.student?.lastName}
                          </p>
                          <p className="text-xs text-slate-500">{r.student?.admissionNo || "-"}</p>
                        </div>
                      ),
                    },
                    {
                      key: "head",
                      header: "Fee head",
                      render: (r: any) => r.feeHead?.name || r.label || "-",
                    },
                    { key: "due", header: "Due", render: (r: any) => formatDate(r.dueDate) },
                    {
                      key: "aging",
                      header: "Aging",
                      render: (r: any) => (
                        <Badge variant={r.agingBucket === "91+" ? "danger" : "warning"}>{r.agingBucket}d</Badge>
                      ),
                    },
                    {
                      key: "balance",
                      header: "Outstanding",
                      render: (r: any) => <span className="font-semibold text-slate-900">{formatCurrency(r.balance)}</span>,
                    },
                  ]}
                />
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {visibleStudentIds.length > 0 && (
                  <Button type="button" size="sm" variant="ghost" onClick={toggleSelectAllVisible}>
                    {allVisibleSelected ? "Deselect visible" : `Select all visible (${visibleStudentIds.length})`}
                  </Button>
                )}
                {defPagination.totalPages > 1 && (
                  <div className="ml-auto flex items-center gap-2">
                    <span className="text-xs text-slate-500">
                      Page {defPagination.page} of {defPagination.totalPages}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={page >= defPagination.totalPages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ledger" className="mt-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Fee-head ledger</h2>
                  <p className="text-sm text-slate-500">Itemized billed, discounted, fined, collected, and remaining totals.</p>
                </div>
                <Button type="button" variant="outline" onClick={() => handleExport("fee-ledger")}>
                  <Download className="mr-1.5 h-4 w-4" />
                  Export
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ["Total Due", ledgerTotals?.totalDue, "bg-slate-50 text-slate-900"],
                  ["Collected", ledgerTotals?.paid, "bg-emerald-50 text-emerald-900"],
                  ["Outstanding", ledgerTotals?.balance, "bg-amber-50 text-amber-900"],
                  ["Discount", ledgerTotals?.discount, "bg-sky-50 text-sky-900"],
                ].map(([label, amount, cls]) => (
                  <div key={String(label)} className={cn("rounded-xl p-4", cls)}>
                    <p className="text-xs font-semibold uppercase tracking-wide opacity-70">{label}</p>
                    <p className="mt-1 text-xl font-bold">{formatCurrency(Number(amount || 0))}</p>
                  </div>
                ))}
              </div>

              <Table
                data={ledgerRows}
                isLoading={ledger.isLoading}
                keyExtractor={(r: any) => String(r._id)}
                emptyMessage="No ledger rows match the selected filters."
                columns={[
                  { key: "head", header: "Fee head", render: (r: any) => r.feeHead?.name || "Unassigned" },
                  { key: "items", header: "Items" },
                  { key: "amount", header: "Base", render: (r: any) => formatCurrency(r.amount) },
                  { key: "discount", header: "Discount", render: (r: any) => formatCurrency(r.discount) },
                  { key: "fine", header: "Fine", render: (r: any) => formatCurrency(r.fine) },
                  { key: "due", header: "Due", render: (r: any) => formatCurrency(r.totalDue) },
                  { key: "paid", header: "Paid", render: (r: any) => formatCurrency(r.paid) },
                  { key: "balance", header: "Balance", render: (r: any) => formatCurrency(r.balance) },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reconciliation" className="mt-4 space-y-5">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Scale className="h-5 w-5 text-primary-600" />
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">Ledger financial reconciliation</h2>
                    <p className="text-sm text-slate-500">
                      Cross-checks Payment + PaymentReversal totals against recorded Fee paid balances.
                    </p>
                  </div>
                </div>
                {auditSummary?.ledger && (
                  <Badge variant={auditSummary.ledger.reconciled ? "success" : "danger"}>
                    {auditSummary.ledger.reconciled
                      ? "Ledger balanced"
                      : `Variance ${formatCurrency(auditSummary.ledger.ledgerVariance || 0)}`}
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {auditSummary && (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <div className="rounded-xl bg-slate-50 p-3.5">
                    <p className="text-xs text-slate-500">Period gross collected</p>
                    <p className="mt-1 text-lg font-bold text-slate-900">
                      {formatCurrency(auditSummary.periodCollections?.grossCollected ?? 0)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3.5">
                    <p className="text-xs text-slate-500">Period reversed</p>
                    <p className="mt-1 text-lg font-bold text-rose-700">
                      {formatCurrency(auditSummary.periodCollections?.reversedAmount ?? 0)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-3.5">
                    <p className="text-xs text-emerald-700">Period net collected</p>
                    <p className="mt-1 text-lg font-bold text-emerald-900">
                      {formatCurrency(auditSummary.periodCollections?.netCollected ?? 0)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3.5">
                    <p className="text-xs text-slate-500">Recorded fee paid</p>
                    <p className="mt-1 text-lg font-bold text-slate-900">
                      {formatCurrency(auditSummary.ledger?.recordedPaid ?? 0)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3.5">
                    <p className="text-xs text-slate-500">Ledger variance</p>
                    <p
                      className={cn(
                        "mt-1 text-lg font-bold",
                        Math.abs(auditSummary.ledger?.ledgerVariance || 0) <= 0.01
                          ? "text-emerald-700"
                          : "text-red-600",
                      )}
                    >
                      {formatCurrency(auditSummary.ledger?.ledgerVariance ?? 0)}
                    </p>
                  </div>
                </div>
              )}

              {Array.isArray(auditSummary?.mismatches) && auditSummary.mismatches.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <p className="text-sm font-semibold text-amber-900">
                    {auditSummary.mismatches.length} fee-level variance record(s) detected
                  </p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {auditSummary.mismatches.slice(0, 6).map((m: any) => (
                      <div key={m._id} className="rounded-lg bg-white px-3 py-2 text-xs text-slate-700 shadow-xs">
                        Fee <span className="font-mono">{m._id}</span> · Recorded {formatCurrency(m.recordedPaid)} vs Net{" "}
                        {formatCurrency(m.netPayments)} (Diff: <strong>{formatCurrency(m.variance)}</strong>)
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Payment allocation exceptions</h2>
                  <p className="text-sm text-slate-500">Payments with unallocated balances or item-ledger differences.</p>
                </div>
                <Button type="button" variant="outline" onClick={() => handleExport("reconciliation-exceptions")}>
                  <Download className="mr-1.5 h-4 w-4" />
                  Export
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <Table
                data={recRows}
                isLoading={recExceptions.isLoading}
                keyExtractor={(r: any) => r._id}
                emptyMessage="No reconciliation exceptions found."
                columns={[
                  { key: "receipt", header: "Receipt", render: (r: any) => r.receiptNo || "-" },
                  { key: "student", header: "Student ID", render: (r: any) => <span className="font-mono text-xs">{r.studentId || "-"}</span> },
                  { key: "date", header: "Date", render: (r: any) => formatDate(r.date) },
                  { key: "amount", header: "Payment", render: (r: any) => formatCurrency(r.amount) },
                  { key: "allocated", header: "Allocated", render: (r: any) => formatCurrency(r.allocatedAmount) },
                  { key: "difference", header: "Difference", render: (r: any) => formatCurrency(r.difference) },
                  { key: "mode", header: "Mode", render: (r: any) => formatLabel(r.mode) },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="bank" className="mt-4 space-y-5">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Smart bank statement import</h2>
                  <p className="text-sm text-slate-500">
                    Upload a CSV/JSON file or paste rows (<code className="text-xs">utr,amount,date,payerUpiId</code>). Duplicate UTRs are safely skipped.
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setBankInput(
                        "utr,amount,date,payerUpiId\nUTR90887766,5000,2026-12-12,parent@upi",
                      )
                    }
                  >
                    <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
                    Load sample CSV
                  </Button>
                  <label className="inline-flex cursor-pointer items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    <Upload className="mr-1.5 h-3.5 w-3.5" />
                    Upload CSV / JSON
                    <input type="file" accept=".csv,.txt,.json" onChange={handleBankFileUpload} className="sr-only" />
                  </label>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <textarea
                aria-label="Bank statement transactions"
                className="input min-h-32 w-full font-mono text-xs"
                value={bankInput}
                onChange={(e) => setBankInput(e.target.value)}
                placeholder={'utr,amount,date,payerUpiId\nABC123456,5000,2026-12-12,name@upi'}
              />

              {bankInput.trim() && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                  {parsedBank.errors.length > 0 ? (
                    <div className="space-y-1 text-red-700">
                      <p className="font-semibold">Found {parsedBank.errors.length} formatting issue(s):</p>
                      <ul className="list-disc pl-4">
                        {parsedBank.errors.slice(0, 5).map((err) => (
                          <li key={err}>{err}</li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="font-medium text-emerald-700">
                      Parsed {parsedBank.rows.length} valid bank transaction(s) totaling{" "}
                      {formatCurrency(parsedBank.rows.reduce((s, r) => s + r.amount, 0))}. Ready to reconcile.
                    </p>
                  )}
                </div>
              )}

              {canWritePayments && (
                <Button
                  type="button"
                  onClick={() => importBankMutation.mutate()}
                  disabled={importBankMutation.isPending || parsedBank.rows.length === 0 || parsedBank.errors.length > 0}
                >
                  <Upload className="mr-1.5 h-4 w-4" />
                  {importBankMutation.isPending ? "Importing…" : `Import & reconcile (${parsedBank.rows.length})`}
                </Button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Bank resolution queue</h2>
                  <p className="text-sm text-slate-500">Match ambiguous or unmatched UTR credits to pending student payment orders.</p>
                </div>
                <select
                  aria-label="Filter bank queue by status"
                  value={bankStatusFilter}
                  onChange={(e) => setBankStatusFilter(e.target.value)}
                  className="input h-9 w-auto py-1 text-sm"
                >
                  <option value="">All statuses</option>
                  <option value="unmatched">Unmatched</option>
                  <option value="ambiguous">Ambiguous</option>
                  <option value="matched">Matched</option>
                  <option value="ignored">Ignored</option>
                </select>
              </div>
            </CardHeader>
            <CardContent>
              <Table
                data={bankRows}
                isLoading={bank.isLoading}
                keyExtractor={(r: any) => r._id}
                emptyMessage="No bank reconciliation records."
                columns={[
                  { key: "utr", header: "UTR", render: (r: any) => <span className="font-mono font-medium">{r.utr}</span> },
                  { key: "date", header: "Date", render: (r: any) => formatDate(r.date) },
                  { key: "payer", header: "Payer UPI", render: (r: any) => r.payerUpiId || "-" },
                  { key: "amount", header: "Amount", render: (r: any) => formatCurrency(r.amount) },
                  {
                    key: "status",
                    header: "Status",
                    render: (r: any) => (
                      <Badge
                        variant={
                          r.status === "matched" ? "success" : r.status === "ambiguous" ? "warning" : r.status === "ignored" ? "default" : "danger"
                        }
                      >
                        {formatLabel(r.status)}
                      </Badge>
                    ),
                  },
                  {
                    key: "candidates",
                    header: "Candidates / actions",
                    render: (r: any) => (
                      <div className="space-y-1.5">
                        {(r.candidateOrderIds || []).map((o: any) => {
                          const oid = o?._id || o;
                          return (
                            <div key={oid} className="flex flex-wrap items-center gap-2">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
                                {oid}
                                {o?.amount ? ` · ${formatCurrency(o.amount)}` : ""}
                              </span>
                              {canWritePayments && r.status !== "matched" && (
                                <Button
                                  size="sm"
                                  disabled={resolveBankMutation.isPending}
                                  onClick={() => resolveBankMutation.mutate({ id: r._id, orderId: oid })}
                                >
                                  Match
                                </Button>
                              )}
                            </div>
                          );
                        })}
                        {canWritePayments && r.status !== "matched" && r.status !== "ignored" && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={ignoreBankMutation.isPending}
                            onClick={() => ignoreBankMutation.mutate(r._id)}
                          >
                            Ignore
                          </Button>
                        )}
                      </div>
                    ),
                  },
                ]}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="policies" className="mt-4">
          <div className="grid gap-4 xl:grid-cols-[340px_1fr]">
            <Card>
              <CardHeader>
                <h2 className="text-lg font-semibold text-slate-900">Fee policy templates</h2>
              </CardHeader>
              <CardContent className="max-h-[540px] space-y-2 overflow-y-auto">
                {(structures.data || []).length === 0 ? (
                  <p className="text-sm text-slate-500">No fee structures found.</p>
                ) : (
                  (structures.data || []).map((s: any) => (
                    <button
                      key={s._id}
                      type="button"
                      onClick={() => openPolicy(s)}
                      className={cn(
                        "w-full rounded-xl border p-3.5 text-left transition-colors",
                        policyId === s._id
                          ? "border-primary-500 bg-primary-50/70"
                          : "border-slate-200 hover:border-slate-300 hover:bg-slate-50",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{formatLabel(s.feeType)}</span>
                        <Badge variant={s.status === "active" ? "success" : "default"}>{formatLabel(s.status || "active")}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {s.classId?.displayName || "Class"} · {formatCurrency(s.amount)}
                      </p>
                    </button>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <h2 className="text-lg font-semibold text-slate-900">Prospective policy editor</h2>
                <p className="text-sm text-slate-500">
                  Material policy edits submit into maker-checker approval before modifying billing structures.
                </p>
              </CardHeader>
              <CardContent>
                {draft ? (
                  <div className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <SelectField
                        label="Fee head"
                        value={draft.feeHeadId}
                        onChange={(e) => setDraft((d: any) => ({ ...d, feeHeadId: e.target.value }))}
                        options={[
                          { value: "", label: "Unmapped" },
                          ...(heads.data || []).map((h) => ({ value: h._id, label: h.name })),
                        ]}
                      />
                      <Input
                        label="Amount"
                        type="number"
                        min="0"
                        value={draft.amount}
                        onChange={(e) => setDraft((d: any) => ({ ...d, amount: Number(e.target.value) }))}
                      />
                      <Input
                        label="Due date"
                        type="date"
                        value={draft.dueDate ? String(draft.dueDate).slice(0, 10) : ""}
                        onChange={(e) => setDraft((d: any) => ({ ...d, dueDate: e.target.value }))}
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <Input
                        label="Concession %"
                        type="number"
                        min="0"
                        max="100"
                        value={draft.concessionPercent}
                        onChange={(e) => setDraft((d: any) => ({ ...d, concessionPercent: Number(e.target.value) }))}
                      />
                      <Input
                        label="Concession amount"
                        type="number"
                        min="0"
                        value={draft.concessionAmount}
                        onChange={(e) => setDraft((d: any) => ({ ...d, concessionAmount: Number(e.target.value) }))}
                      />
                      <SelectField
                        label="Status"
                        value={draft.status}
                        onChange={(e) => setDraft((d: any) => ({ ...d, status: e.target.value }))}
                        options={[
                          { value: "draft", label: "Draft" },
                          { value: "active", label: "Active" },
                          { value: "archived", label: "Archived" },
                        ]}
                      />
                    </div>

                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-sm font-semibold text-slate-800">Concession / scholarship rules</span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setDraft((d: any) => ({
                              ...d,
                              concessionRules: [
                                ...d.concessionRules,
                                { name: "New rule", code: "CUSTOM", valueType: "fixed", value: 0, active: true },
                              ],
                            }))
                          }
                        >
                          Add rule
                        </Button>
                      </div>
                      {draft.concessionRules.map((r: any, i: number) => (
                        <div key={i} className="mb-2 grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-[1fr_130px_120px_auto]">
                          <Input
                            value={r.name}
                            onChange={(e) =>
                              setDraft((d: any) => ({
                                ...d,
                                concessionRules: d.concessionRules.map((x: any, j: number) =>
                                  j === i ? { ...x, name: e.target.value } : x,
                                ),
                              }))
                            }
                          />
                          <SelectField
                            value={r.valueType}
                            onChange={(e) =>
                              setDraft((d: any) => ({
                                ...d,
                                concessionRules: d.concessionRules.map((x: any, j: number) =>
                                  j === i ? { ...x, valueType: e.target.value } : x,
                                ),
                              }))
                            }
                            options={[
                              { value: "fixed", label: "Fixed" },
                              { value: "percent", label: "Percent" },
                            ]}
                          />
                          <Input
                            type="number"
                            min="0"
                            value={r.value}
                            onChange={(e) =>
                              setDraft((d: any) => ({
                                ...d,
                                concessionRules: d.concessionRules.map((x: any, j: number) =>
                                  j === i ? { ...x, value: Number(e.target.value) } : x,
                                ),
                              }))
                            }
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setDraft((d: any) => ({
                                ...d,
                                concessionRules: d.concessionRules.filter((_: any, j: number) => j !== i),
                              }))
                            }
                          >
                            Remove
                          </Button>
                        </div>
                      ))}
                    </div>

                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                      <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-amber-900">
                        <AlertTriangle className="h-4 w-4" />
                        Late fee policy
                      </div>
                      <div className="grid gap-3 sm:grid-cols-4">
                        <label className="flex items-center gap-2 text-sm text-slate-700">
                          <input
                            type="checkbox"
                            checked={!!draft.lateFeePolicy.enabled}
                            onChange={(e) =>
                              setDraft((d: any) => ({
                                ...d,
                                lateFeePolicy: { ...d.lateFeePolicy, enabled: e.target.checked },
                              }))
                            }
                          />
                          Enabled
                        </label>
                        <Input
                          label="Grace days"
                          type="number"
                          min="0"
                          value={draft.lateFeePolicy.graceDays}
                          onChange={(e) =>
                            setDraft((d: any) => ({
                              ...d,
                              lateFeePolicy: { ...d.lateFeePolicy, graceDays: Number(e.target.value) },
                            }))
                          }
                        />
                        <SelectField
                          label="Type"
                          value={draft.lateFeePolicy.valueType}
                          onChange={(e) =>
                            setDraft((d: any) => ({
                              ...d,
                              lateFeePolicy: { ...d.lateFeePolicy, valueType: e.target.value },
                            }))
                          }
                          options={[
                            { value: "fixed", label: "Fixed" },
                            { value: "percent", label: "Percent" },
                          ]}
                        />
                        <Input
                          label="Value"
                          type="number"
                          min="0"
                          value={draft.lateFeePolicy.value}
                          onChange={(e) =>
                            setDraft((d: any) => ({
                              ...d,
                              lateFeePolicy: { ...d.lateFeePolicy, value: Number(e.target.value) },
                            }))
                          }
                        />
                      </div>
                    </div>

                    {canWriteFees && (
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          onClick={() => requestPolicyMutation.mutate()}
                          disabled={requestPolicyMutation.isPending}
                        >
                          <ShieldCheck className="mr-1.5 h-4 w-4" />
                          {requestPolicyMutation.isPending ? "Submitting…" : "Submit for approval"}
                        </Button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex min-h-72 items-center justify-center text-sm text-slate-500">
                    Select a fee policy template from the left to edit and submit changes.
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="approvals" className="mt-4">
          <Card>
            <CardHeader>
              <h2 className="text-lg font-semibold text-slate-900">Maker-checker approval queue</h2>
              <p className="text-sm text-slate-500">Dual-control governance: the requester cannot approve their own change.</p>
            </CardHeader>
            <CardContent className="space-y-3">
              {pendingApprovals.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
                  No pending fee policy approvals.
                </div>
              ) : (
                pendingApprovals.map((item: any) => {
                  const summaryChips = summarizePolicyProposal(item.proposedChanges, feeHeadNameMap);
                  return (
                    <div
                      key={item._id}
                      className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="warning">Pending review</Badge>
                          <span className="font-semibold text-slate-900">
                            {formatLabel(item.feeStructureId?.feeType || "Fee Structure")}
                          </span>
                          <span className="text-xs text-slate-500">
                            Requested by {item.requestedBy?.email || item.requestedBy?._id || "-"} on{" "}
                            {formatDate(item.requestedAt)}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {summaryChips.map((chip) => (
                            <span
                              key={chip.label}
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-700"
                            >
                              <span className="text-slate-500">{chip.label}:</span>
                              <strong className="capitalize text-slate-900">{chip.value}</strong>
                            </span>
                          ))}
                        </div>
                      </div>

                      {canWriteFees && (
                        <div className="flex shrink-0 items-center gap-2">
                          <Button
                            size="sm"
                            disabled={reviewPolicyMutation.isPending}
                            onClick={() => reviewPolicyMutation.mutate({ id: item._id, approved: true })}
                          >
                            <CheckCircle2 className="mr-1.5 h-4 w-4" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={reviewPolicyMutation.isPending}
                            onClick={() => {
                              setRejectReason("Rejected during maker-checker review");
                              setRejectTarget(item._id);
                            }}
                          >
                            <XCircle className="mr-1.5 h-4 w-4" />
                            Reject
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-primary-600" />
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Safe itemized fee generation</h2>
              <p className="text-sm text-slate-500">
                Select a Class and Academic Year above to preview billed dues. Unmapped structures are never guessed into a fee head.
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => previewGenMutation.mutate()}
              disabled={!filters.classId || !filters.academicYear || previewGenMutation.isPending}
            >
              {previewGenMutation.isPending ? "Calculating…" : "Preview generation"}
            </Button>
            {generation && canWriteFees && (
              <Button
                type="button"
                onClick={() => generateMutation.mutate()}
                disabled={generateMutation.isPending || generation.unmappedStructures > 0}
              >
                {generateMutation.isPending ? "Generating…" : "Confirm itemized generation"}
              </Button>
            )}
            {(!filters.classId || !filters.academicYear) && (
              <span className="text-xs text-slate-500">Choose both Class and Academic Year in filters above first.</span>
            )}
          </div>

          {generation && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                ["Students", generation.students],
                ["Structures", generation.structures],
                ["New fees", generation.prospectiveFees],
                ["New items", generation.prospectiveItems],
                ["Unmapped", generation.unmappedStructures],
              ].map(([label, val]) => (
                <div
                  key={String(label)}
                  className={cn(
                    "rounded-xl p-3",
                    label === "Unmapped" && Number(val) > 0 ? "border border-amber-300 bg-amber-50" : "bg-slate-50",
                  )}
                >
                  <p className="text-xs text-slate-500">{label}</p>
                  <p className="mt-1 text-lg font-bold text-slate-900">{val}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <FeeHeadsModal
        isOpen={headsModalOpen}
        onClose={() => setHeadsModalOpen(false)}
        heads={heads.data || []}
        canWrite={canWriteFees}
        onNotice={(msg) => setMessage(msg)}
      />

      <Modal isOpen={Boolean(rejectTarget)} onClose={() => setRejectTarget(null)} title="Reject policy proposal" size="sm">
        <div className="space-y-4">
          <Input
            label="Rejection reason"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Explain why this change needs revision"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={reviewPolicyMutation.isPending}
              onClick={() =>
                rejectTarget &&
                reviewPolicyMutation.mutate({ id: rejectTarget, approved: false, reason: rejectReason })
              }
            >
              Confirm rejection
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
