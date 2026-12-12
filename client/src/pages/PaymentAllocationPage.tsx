import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Eraser,
  FileDown,
  RefreshCw,
  Search,
  Sparkles,
  Split,
  Wand2,
} from "lucide-react";
import { Button } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Input } from "../components/ui/Input";
import {
  computeAllocationSummary,
  extractApiError,
  planFifoAllocationDraft,
  roundMoney,
  type AllocationLedgerEntry,
  type FeeItemAllocatable,
} from "../components/fees/feeOperationsHelpers";
import api from "../lib/api";
import { useAuth } from "../hooks";
import { useUIStore } from "../store/uiStore";
import { cn, formatCurrency, formatDate, formatDateTime } from "../utils";

interface PaymentRecord {
  _id: string;
  receiptNo?: string;
  amount: number;
  mode: string;
  date: string;
  transactionId?: string;
  feeId?: string | { _id?: string };
  studentId?:
    | string
    | {
        _id?: string;
        firstName?: string;
        lastName?: string;
        admissionNo?: string;
      };
}

function refId(value: unknown): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  return String((value as { _id?: string })._id || "");
}

function studentLabel(student: PaymentRecord["studentId"]): string {
  if (!student) return "-";
  if (typeof student === "string") return student;
  const full = `${student.firstName || ""} ${student.lastName || ""}`.trim();
  return full || student._id || "-";
}

export default function PaymentAllocationPage() {
  const qc = useQueryClient();
  const { hasPermission } = useAuth();
  const addToast = useUIStore((state) => state.addToast);

  const canWritePayments = hasPermission("payments:write");
  const canOpenFeeOps = hasPermission("fees:read");

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [modeFilter, setModeFilter] = useState("");
  const [selectedPaymentId, setSelectedPaymentId] = useState("");
  const [draftAmounts, setDraftAmounts] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");

  const paymentsQuery = useQuery({
    queryKey: ["manualAlloc", "payments", page],
    queryFn: async () => (await api.get(`/fees/payments?page=${page}&limit=25`)).data,
  });

  const payments: PaymentRecord[] = useMemo(
    () => paymentsQuery.data?.data ?? [],
    [paymentsQuery.data?.data],
  );
  const pagination = paymentsQuery.data?.pagination ?? { page: 1, total: 0, totalPages: 1 };

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (modeFilter && p.mode !== modeFilter) return false;
      if (!q) return true;
      const studentName = studentLabel(p.studentId).toLowerCase();
      const admissionNo = typeof p.studentId === "object" ? (p.studentId?.admissionNo || "").toLowerCase() : "";
      return (
        (p.receiptNo || "").toLowerCase().includes(q) ||
        studentName.includes(q) ||
        admissionNo.includes(q) ||
        (p.transactionId || "").toLowerCase().includes(q)
      );
    });
  }, [payments, search, modeFilter]);

  const selectedPayment = useMemo(
    () => payments.find((p) => p._id === selectedPaymentId) || null,
    [payments, selectedPaymentId],
  );

  useEffect(() => {
    if (!selectedPaymentId && payments.length > 0) {
      setSelectedPaymentId(payments[0]._id);
    }
  }, [payments, selectedPaymentId]);

  useEffect(() => {
    setDraftAmounts({});
  }, [selectedPaymentId]);

  const selectedStudentId = refId(selectedPayment?.studentId);
  const selectedFeeId = refId(selectedPayment?.feeId);

  const detailQuery = useQuery({
    queryKey: ["manualAlloc", "detail", selectedPaymentId],
    enabled: Boolean(selectedPaymentId),
    queryFn: async () => (await api.get(`/fees/payments/${selectedPaymentId}/allocations`)).data,
  });

  const studentItemsQuery = useQuery({
    queryKey: ["manualAlloc", "studentItems", selectedStudentId],
    enabled: Boolean(selectedStudentId),
    queryFn: async () => (await api.get(`/fees/student/${selectedStudentId}/items`)).data,
  });

  const ledgerRows: AllocationLedgerEntry[] = useMemo(
    () => detailQuery.data?.data ?? [],
    [detailQuery.data?.data],
  );

  const budget = useMemo(
    () => computeAllocationSummary(selectedPayment?.amount || 0, ledgerRows),
    [selectedPayment?.amount, ledgerRows],
  );

  const allocatableItems: FeeItemAllocatable[] = useMemo(() => {
    const raw: FeeItemAllocatable[] = studentItemsQuery.data?.data ?? [];
    return raw.filter((item) => {
      const itemFeeId = refId(item.feeId);
      const sameFee = !selectedFeeId || !itemFeeId || itemFeeId === selectedFeeId;
      return sameFee && Number(item.balance || 0) > 0;
    });
  }, [studentItemsQuery.data?.data, selectedFeeId]);

  const manualRows = useMemo(() => {
    const rows: Array<{ feeItemId: string; amount: number }> = [];
    for (const item of allocatableItems) {
      const num = Number(draftAmounts[item._id] || 0);
      if (Number.isFinite(num) && num > 0) {
        rows.push({ feeItemId: item._id, amount: roundMoney(num) });
      }
    }
    return rows;
  }, [allocatableItems, draftAmounts]);

  const draftTotal = useMemo(
    () => roundMoney(manualRows.reduce((sum, row) => sum + row.amount, 0)),
    [manualRows],
  );

  const validationError = useMemo(() => {
    if (!selectedPayment) return "";
    if (draftTotal > budget.remainingBudget + 0.009) {
      return `Draft total (${formatCurrency(draftTotal)}) exceeds remaining unallocated payment budget (${formatCurrency(budget.remainingBudget)}).`;
    }
    for (const row of manualRows) {
      const target = allocatableItems.find((i) => i._id === row.feeItemId);
      if (target && row.amount > Number(target.balance) + 0.009) {
        return `Allocation for "${target.label || "Fee item"}" exceeds its remaining balance (${formatCurrency(target.balance)}).`;
      }
    }
    return "";
  }, [selectedPayment, draftTotal, budget.remainingBudget, manualRows, allocatableItems]);

  const invalidateSelected = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["manualAlloc", "payments"] }),
      qc.invalidateQueries({ queryKey: ["manualAlloc", "detail", selectedPaymentId] }),
      qc.invalidateQueries({ queryKey: ["manualAlloc", "studentItems", selectedStudentId] }),
    ]);
  };

  const manualSaveMutation = useMutation({
    mutationFn: () => api.post(`/fees/payments/${selectedPaymentId}/allocate-manual`, { allocations: manualRows }),
    onSuccess: async (res) => {
      const allocated = res.data?.allocation?.allocated ?? draftTotal;
      const unallocated = res.data?.allocation?.unallocated ?? 0;
      const msg = `Allocated ${formatCurrency(allocated)} manually; ${formatCurrency(unallocated)} unallocated remaining.`;
      setMessage(msg);
      addToast(msg, "success");
      setDraftAmounts({});
      await invalidateSelected();
    },
    onError: (err) => setMessage(extractApiError(err, "Manual allocation failed.")),
  });

  const autoFifoMutation = useMutation({
    mutationFn: () => api.post(`/fees/payments/${selectedPaymentId}/allocate`),
    onSuccess: async (res) => {
      const allocated = res.data?.allocation?.allocated ?? 0;
      const unallocated = res.data?.allocation?.unallocated ?? 0;
      const msg = `FIFO allocation complete: ${formatCurrency(allocated)} allocated; ${formatCurrency(unallocated)} unallocated.`;
      setMessage(msg);
      addToast(msg, "success");
      setDraftAmounts({});
      await invalidateSelected();
    },
    onError: (err) => setMessage(extractApiError(err, "Auto FIFO allocation failed.")),
  });

  async function downloadReceipt() {
    if (!selectedPayment) return;
    try {
      const res = await api.get(`/fees/receipt/${selectedPayment._id}`, { responseType: "blob" });
      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `receipt-${selectedPayment.receiptNo || selectedPayment._id}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setMessage(extractApiError(err, "Unable to download receipt PDF."));
    }
  }

  function fillFifoDraft() {
    const plan = planFifoAllocationDraft(budget.remainingBudget, allocatableItems);
    const next: Record<string, string> = {};
    Object.entries(plan).forEach(([id, amount]) => {
      next[id] = String(amount);
    });
    setDraftAmounts(next);
  }

  function fillItemMax(item: FeeItemAllocatable) {
    const otherUsed = manualRows
      .filter((r) => r.feeItemId !== item._id)
      .reduce((sum, r) => sum + r.amount, 0);
    const availableForThis = Math.max(0, roundMoney(budget.remainingBudget - otherUsed));
    const maxAllowed = roundMoney(Math.min(Number(item.balance || 0), availableForThis));
    setDraftAmounts((prev) => ({
      ...prev,
      [item._id]: maxAllowed > 0 ? String(maxAllowed) : "",
    }));
  }

  return (
    <div className="space-y-6 pb-8">
      <section className="rounded-3xl bg-primary-950 px-6 py-6 text-white sm:px-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-sky-300">
              <Split className="h-3.5 w-3.5" />
              Payment Allocation Workbench
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Manual &amp; FIFO payment allocation</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300">
              Inspect a payment&apos;s allocation ledger and distribute remaining funds across exact student FeeItems visually—no raw JSON required.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canOpenFeeOps && (
              <Link to="/fee-operations">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="border-white/20 bg-white/10 text-white hover:bg-white/20"
                >
                  <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                  Fee operations
                </Button>
              </Link>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="border-white/20 bg-white/10 text-white hover:bg-white/20"
              onClick={() => void paymentsQuery.refetch()}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Refresh
            </Button>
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

      <div className="grid gap-5 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.45fr)]">
        <Card className="flex flex-col">
          <CardHeader className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Receipts &amp; payments</h2>
                <p className="text-xs text-slate-500">Select a receipt to inspect or allocate.</p>
              </div>
              <Badge variant="default">{pagination.total} total</Badge>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                placeholder="Search receipt, student, UTR…"
                leftIcon={<Search className="h-4 w-4" />}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select
                aria-label="Filter payments by mode"
                value={modeFilter}
                onChange={(e) => setModeFilter(e.target.value)}
                className="input h-10 sm:w-36"
              >
                <option value="">All modes</option>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="bank_transfer">Bank transfer</option>
                <option value="cheque">Cheque</option>
                <option value="online">Online</option>
              </select>
            </div>
          </CardHeader>

          <CardContent className="flex-1 space-y-2.5">
            {paymentsQuery.isLoading ? (
              <p role="status" className="py-10 text-center text-sm text-slate-500">
                Loading payments…
              </p>
            ) : paymentsQuery.isError ? (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {extractApiError(paymentsQuery.error, "Unable to load payments.")}
              </div>
            ) : filteredPayments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
                No matching payments found.
              </div>
            ) : (
              <div className="max-h-[560px] space-y-2 overflow-y-auto pr-1">
                {filteredPayments.map((p) => {
                  const selected = p._id === selectedPaymentId;
                  const adm = typeof p.studentId === "object" ? p.studentId?.admissionNo : "";
                  return (
                    <button
                      key={p._id}
                      type="button"
                      onClick={() => setSelectedPaymentId(p._id)}
                      className={cn(
                        "w-full rounded-xl border p-3.5 text-left transition-all",
                        selected
                          ? "border-primary-500 bg-primary-50/75 ring-1 ring-primary-500/30"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-900">
                              {p.receiptNo || p._id.slice(-8)}
                            </span>
                            <Badge variant="default" className="uppercase">
                              {p.mode.replace(/_/g, " ")}
                            </Badge>
                          </div>
                          <p className="mt-1 text-sm font-semibold text-slate-900">{studentLabel(p.studentId)}</p>
                          <p className="text-xs text-slate-500">
                            {adm ? `${adm} · ` : ""}
                            {formatDate(p.date)}
                          </p>
                        </div>
                        <span className="text-base font-bold text-slate-900">{formatCurrency(p.amount)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="text-xs text-slate-500">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <div className="flex gap-2">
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
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-5">
          {!selectedPayment ? (
            <Card>
              <CardContent className="flex min-h-72 flex-col items-center justify-center text-center">
                <CreditCard className="h-10 w-10 text-slate-300" />
                <p className="mt-3 font-semibold text-slate-800">Select a payment receipt</p>
                <p className="mt-1 text-sm text-slate-500">
                  Pick a payment from the left queue to inspect its allocation history and open fee items.
                </p>
              </CardContent>
            </Card>
          ) : (
            <>
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-lg font-semibold text-slate-900">
                          Receipt {selectedPayment.receiptNo || selectedPayment._id.slice(-8)}
                        </h2>
                        <Badge variant={budget.isFullyAllocated ? "success" : "warning"}>
                          {budget.isFullyAllocated ? "Fully allocated" : "Unallocated budget available"}
                        </Badge>
                      </div>
                      <p className="mt-1 text-sm text-slate-500">
                        {studentLabel(selectedPayment.studentId)} · Paid on {formatDate(selectedPayment.date)} via{" "}
                        <span className="uppercase">{selectedPayment.mode.replace(/_/g, " ")}</span>
                      </p>
                    </div>
                    <Button type="button" size="sm" variant="outline" onClick={downloadReceipt}>
                      <FileDown className="mr-1.5 h-3.5 w-3.5" />
                      Receipt PDF
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-xl bg-slate-50 p-3.5">
                      <p className="text-xs text-slate-500">Payment total</p>
                      <p className="mt-1 text-lg font-bold text-slate-900">{formatCurrency(selectedPayment.amount)}</p>
                    </div>
                    <div className="rounded-xl bg-emerald-50 p-3.5">
                      <p className="text-xs text-emerald-700">Allocated</p>
                      <p className="mt-1 text-lg font-bold text-emerald-900">{formatCurrency(budget.netAllocated)}</p>
                    </div>
                    <div className="rounded-xl bg-amber-50 p-3.5">
                      <p className="text-xs text-amber-700">Remaining budget</p>
                      <p className="mt-1 text-lg font-bold text-amber-900">{formatCurrency(budget.remainingBudget)}</p>
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-2 text-sm font-semibold text-slate-800">Allocation ledger</h3>
                    {detailQuery.isLoading ? (
                      <p className="text-xs text-slate-500">Loading ledger…</p>
                    ) : ledgerRows.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-500">
                        No allocation ledger entries recorded for this receipt yet.
                      </div>
                    ) : (
                      <div className="overflow-hidden rounded-xl border border-slate-200">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                            <tr>
                              <th className="px-3 py-2 font-semibold">Fee item</th>
                              <th className="px-3 py-2 font-semibold">Type</th>
                              <th className="px-3 py-2 font-semibold">Amount</th>
                              <th className="px-3 py-2 font-semibold">Recorded</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {ledgerRows.map((entry, idx) => {
                              const itemLabel =
                                typeof entry.feeItemId === "object"
                                  ? entry.feeItemId?.label || entry.feeItemId?._id
                                  : entry.feeItemId;
                              const isReversal = entry.type === "reversal";
                              return (
                                <tr key={entry._id || idx}>
                                  <td className="px-3 py-2 font-medium text-slate-800">{itemLabel || "Fee item"}</td>
                                  <td className="px-3 py-2">
                                    <Badge variant={isReversal ? "danger" : "success"}>
                                      {isReversal ? "Reversal" : "Allocation"}
                                    </Badge>
                                  </td>
                                  <td className="px-3 py-2 font-semibold text-slate-900">
                                    {isReversal ? "-" : ""}
                                    {formatCurrency(entry.amount)}
                                  </td>
                                  <td className="px-3 py-2 text-slate-500">
                                    {entry.createdAt ? formatDateTime(entry.createdAt) : "-"}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">Split across open student FeeItems</h3>
                      <p className="text-xs text-slate-500">
                        Enter custom amounts per due item, preview FIFO distribution, or auto-allocate oldest-due first.
                      </p>
                    </div>
                    {canWritePayments && !budget.isFullyAllocated && allocatableItems.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" variant="outline" onClick={fillFifoDraft}>
                          <Wand2 className="mr-1.5 h-3.5 w-3.5" />
                          Fill draft FIFO
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => autoFifoMutation.mutate()}
                          disabled={autoFifoMutation.isPending}
                        >
                          <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                          {autoFifoMutation.isPending ? "Running FIFO…" : "Auto-allocate FIFO"}
                        </Button>
                        {Object.keys(draftAmounts).length > 0 && (
                          <Button type="button" size="sm" variant="ghost" onClick={() => setDraftAmounts({})}>
                            <Eraser className="mr-1 h-3.5 w-3.5" />
                            Clear
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {studentItemsQuery.isLoading ? (
                    <p role="status" className="text-sm text-slate-500">
                      Loading open fee items…
                    </p>
                  ) : budget.isFullyAllocated ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                      This receipt is already 100% allocated across FeeItems.
                    </div>
                  ) : allocatableItems.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-sm text-slate-500">
                      No open FeeItems with pending balance remain for this student&apos;s fee record.
                    </div>
                  ) : (
                    <>
                      <div className="space-y-2.5">
                        {allocatableItems.map((item) => {
                          const headName = item.feeHeadId?.name;
                          return (
                            <div
                              key={item._id}
                              className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-slate-900">
                                    {item.label || headName || "Fee item"}
                                  </span>
                                  {headName && <Badge variant="info">{headName}</Badge>}
                                </div>
                                <p className="mt-1 text-xs text-slate-500">
                                  Due {item.dueDate ? formatDate(item.dueDate) : "N/A"} · Total{" "}
                                  {formatCurrency(item.totalDue)} · Paid {formatCurrency(item.paidAmount)} ·{" "}
                                  <strong className="text-slate-900">Open {formatCurrency(item.balance)}</strong>
                                </p>
                              </div>

                              {canWritePayments && (
                                <div className="flex shrink-0 items-center gap-2">
                                  <div className="w-32">
                                    <Input
                                      aria-label={`Allocate amount for ${item.label || headName || item._id}`}
                                      type="number"
                                      min="0"
                                      max={item.balance}
                                      step="0.01"
                                      placeholder="0.00"
                                      value={draftAmounts[item._id] ?? ""}
                                      onChange={(e) =>
                                        setDraftAmounts((prev) => ({ ...prev, [item._id]: e.target.value }))
                                      }
                                    />
                                  </div>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => fillItemMax(item)}
                                  >
                                    Max
                                  </Button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {validationError && (
                        <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                          {validationError}
                        </p>
                      )}

                      {canWritePayments && (
                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                          <div className="text-sm text-slate-600">
                            Draft total: <strong className="text-slate-900">{formatCurrency(draftTotal)}</strong>{" "}
                            <span className="text-xs text-slate-400">
                              ({formatCurrency(Math.max(0, roundMoney(budget.remainingBudget - draftTotal)))} leftover)
                            </span>
                          </div>
                          <Button
                            type="button"
                            disabled={
                              manualSaveMutation.isPending || manualRows.length === 0 || Boolean(validationError)
                            }
                            onClick={() => manualSaveMutation.mutate()}
                          >
                            <CheckCircle2 className="mr-1.5 h-4 w-4" />
                            {manualSaveMutation.isPending ? "Allocating…" : "Apply manual allocation"}
                          </Button>
                        </div>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
