import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  IndianRupee,
  Receipt,
  Smartphone,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useSearchParams } from "react-router-dom";
import { Card, CardContent, CardHeader } from "../components/ui/Card";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { SpringNumber } from "../components/motion/SpringNumber";
import { computeFeePaymentProgress } from "../components/portal/portalHelpers";
import api, { getApiErrorMessage } from "../lib/api";
import { cn, formatCurrency, formatDate } from "../utils";
import { useAuth } from "../hooks";
import { useUIStore } from "../store/uiStore";

const statusVariant: Record<string, "success" | "warning" | "danger" | "info" | "secondary"> = {
  paid: "success",
  partial: "warning",
  overdue: "danger",
  pending: "info",
  waived: "secondary",
};

export default function PortalFeesPage() {
  const [params] = useSearchParams();
  const { user } = useAuth();
  return <FeeWorkspace key={JSON.stringify([user?._id ?? user?.email, params.get("childId")])} />;
}

function FeeWorkspace() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const addToast = useUIStore((state) => state.addToast);
  const [params, setParams] = useSearchParams();

  const [statusFilter, setStatusFilter] = useState<"all" | "unpaid" | "paid">("all");
  const [payingFeeId, setPayingFeeId] = useState<string | null>(null);
  const [paymentDetails, setPaymentDetails] = useState<any>(null);
  const [utr, setUtr] = useState("");
  const [payerUpiId, setPayerUpiId] = useState("");

  const childId = params.get("childId") || "";
  const isParent = user?.role === "parent";

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["portal-fees", user?._id ?? user?.email, user?.role, childId],
    queryFn: async () =>
      (await api.get(`/portal/fees${isParent && childId ? `?childId=${encodeURIComponent(childId)}` : ""}`)).data,
  });

  const startPayment = useMutation({
    mutationFn: async (fee: any) => {
      const order = (
        await api.post("/fees/payments/orders", {
          feeId: fee._id,
          currency: "INR",
          idempotencyKey: `upi-${fee._id}`,
        })
      ).data.order;
      return (await api.get(`/fees/payments/orders/${order._id}/upi`)).data;
    },
    onSuccess: (details) => {
      setPaymentDetails(details);
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Could not prepare UPI payment."), "error"),
  });

  const submitPayment = useMutation({
    mutationFn: async () =>
      (
        await api.post(`/fees/payments/orders/${paymentDetails.order._id}/submit`, {
          utr: utr.trim(),
          payerUpiId: payerUpiId.trim() || undefined,
        })
      ).data,
    onSuccess: () => {
      setUtr("");
      setPayerUpiId("");
      void queryClient.invalidateQueries({ queryKey: ["portal-fees"] });
      setPaymentDetails((current: any) => (current ? { ...current, submitted: true } : current));
      addToast("UTR submitted for school bank verification.", "success");
    },
    onError: (err) => addToast(getApiErrorMessage(err, "Could not submit UTR reference."), "error"),
  });

  const fees = useMemo(() => (data?.fees ?? []) as any[], [data?.fees]);
  const filteredFees = useMemo(() => {
    if (statusFilter === "unpaid") return fees.filter((f) => Number(f.balance || 0) > 0);
    if (statusFilter === "paid") return fees.filter((f) => Number(f.balance || 0) <= 0);
    return fees;
  }, [fees, statusFilter]);

  const copyUpiVpa = async (vpa: string) => {
    try {
      await navigator.clipboard.writeText(vpa);
      addToast("UPI ID copied to clipboard.", "success");
    } catch {
      addToast("Unable to copy UPI ID.", "error");
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-3xl bg-slate-200" />
        <div className="h-32 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (isError) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="font-semibold text-rose-700">Fees are unavailable right now.</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => refetch()}>
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }

  const students = data?.students || [];
  const selectedStudentId = childId || data?.selectedStudentId || "";
  const student = students.find((item: any) => item._id === selectedStudentId);
  const summary = data?.summary || { totalDue: 0, paid: 0, balance: 0, overdue: 0 };
  const progress = computeFeePaymentProgress(summary.totalDue, summary.paid);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary-700">Zero-Fee Direct UPI Payments</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-950 sm:text-3xl">Fees</h1>
          <p className="mt-1 text-sm text-slate-600">
            Review academic-year dues and pay directly to the school’s verified UPI account with zero gateway charges.
          </p>
          {student ? (
            <p className="mt-2 text-xs font-bold text-slate-700">
              {student.firstName} {student.lastName} · {student.class}
              {student.section ? ` · Sec ${student.section}` : ""}
            </p>
          ) : isParent && students.length > 1 ? (
            <p className="mt-2 text-xs font-bold text-slate-700">Showing all linked children</p>
          ) : null}
        </div>
      </header>

      {isParent && students.length > 1 && (
        <Card>
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-sm font-bold text-slate-950">Selected child</h2>
            <div className="w-full sm:w-72">
              <label className="sr-only" htmlFor="fees-child">
                Choose a child
              </label>
              <select
                id="fees-child"
                value={selectedStudentId}
                onChange={(e) => setParams(e.target.value ? { childId: e.target.value } : {})}
                className="input h-9 text-xs"
              >
                <option value="">All children</option>
                {students.map((item: any) => (
                  <option key={item._id} value={item._id}>
                    {item.firstName} {item.lastName} · {item.class}
                    {item.section ? ` · ${item.section}` : ""}
                  </option>
                ))}
              </select>
            </div>
          </CardHeader>
        </Card>
      )}

      {/* KPI Strip + Progress Bar */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Total Due", value: summary.totalDue, icon: IndianRupee, tone: "bg-slate-100 text-slate-700" },
          { label: "Paid", value: summary.paid, icon: Receipt, tone: "bg-emerald-50 text-emerald-700" },
          { label: "Balance", value: summary.balance, icon: CreditCard, tone: "bg-primary-50 text-primary-700" },
          { label: "Overdue", value: summary.overdue, icon: AlertTriangle, tone: "bg-rose-50 text-rose-700" },
        ].map(({ label, value, icon: Icon, tone }) => (
          <Card key={label}>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
                <p className="mt-1.5 text-xl font-bold text-slate-950">
                  <SpringNumber value={Number(value || 0)} formatter={(v) => formatCurrency(Math.round(v))} />
                </p>
              </div>
              <div className={cn("flex h-10 w-10 items-center justify-center rounded-xl", tone)}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {summary.totalDue > 0 && (
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-600">Annual Fee Payment Progress</span>
              <span className="font-bold text-emerald-700">{progress.percentPaid}% paid</span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${progress.percentPaid}%` }}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Active UPI Payment Box */}
      {paymentDetails && (
        <Card className="border-primary-300 bg-primary-50/30">
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-950">Pay School Fee via UPI</h2>
              <p className="text-xs text-slate-600">
                1. Scan QR or open UPI app · 2. Pay exact amount · 3. Enter 12-digit UTR for verification
              </p>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setPaymentDetails(null)}>
              Dismiss
            </Button>
          </CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-[auto_1fr] md:items-start">
            <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <QRCodeSVG value={paymentDetails.upiUrl} size={200} includeMargin />
              <a
                href={paymentDetails.upiUrl}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-700"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open in UPI App
              </a>
            </div>

            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Payee Details</p>
                <p className="mt-1 text-base font-bold text-slate-950">{paymentDetails.payee.name}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <code className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                    {paymentDetails.payee.upiVpa}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyUpiVpa(paymentDetails.payee.upiVpa)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-primary-700 hover:underline"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy VPA
                  </button>
                </div>
                <p className="mt-3 text-2xl font-extrabold text-primary-700">
                  {formatCurrency(paymentDetails.order.amount)}
                </p>
              </div>

              {paymentDetails.submitted ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <span>
                    UTR submitted successfully. The school accounts team will verify your payment against the bank
                    statement and issue your receipt.
                  </span>
                </div>
              ) : (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    submitPayment.mutate();
                  }}
                  className="space-y-3"
                >
                  <label className="block text-xs font-bold text-slate-700">
                    UTR / Transaction Reference
                    <input
                      value={utr}
                      onChange={(e) => setUtr(e.target.value)}
                      required
                      minLength={6}
                      maxLength={35}
                      className="input mt-1"
                      placeholder="Enter 12-digit UTR after paying"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Your UPI ID <span className="font-normal text-slate-400">(optional)</span>
                    <input
                      value={payerUpiId}
                      onChange={(e) => setPayerUpiId(e.target.value)}
                      maxLength={255}
                      className="input mt-1"
                      placeholder="name@okaxis"
                    />
                  </label>
                  <Button
                    type="submit"
                    className="w-full"
                    loading={submitPayment.isPending}
                    disabled={!utr.trim()}
                  >
                    Submit Payment for Verification
                  </Button>
                </form>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Fee Records List */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-bold text-slate-950">Fee Records ({filteredFees.length})</h2>
          <div className="flex gap-1.5">
            {(
              [
                { value: "all", label: `All (${fees.length})` },
                { value: "unpaid", label: "Due / Overdue" },
                { value: "paid", label: "Paid" },
              ] as const
            ).map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setStatusFilter(f.value)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-semibold transition",
                  statusFilter === f.value
                    ? "border-primary-600 bg-primary-600 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {filteredFees.length === 0 ? (
            <div className="py-12 text-center">
              <CreditCard className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 font-semibold text-slate-900">No fee records in this filter</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredFees.map((fee: any) => (
                <div key={fee._id} className="grid gap-3 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold capitalize text-slate-900">{fee.feeType || "Fee"}</p>
                      <Badge variant={statusVariant[fee.status] || "secondary"}>{fee.status}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {fee.academicYear || "Academic year"}
                      {fee.dueDate ? ` · Due ${formatDate(fee.dueDate)}` : ""}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-base font-extrabold tabular-nums text-slate-950">
                      {formatCurrency(fee.balance)}
                    </p>
                    <p className="text-xs text-slate-500">of {formatCurrency(fee.totalDue)} remaining</p>
                    {fee.balance > 0 && (
                      <Button
                        size="sm"
                        className="mt-2"
                        loading={startPayment.isPending && payingFeeId === fee._id}
                        disabled={startPayment.isPending || submitPayment.isPending}
                        onClick={() => {
                          setPayingFeeId(fee._id);
                          setPaymentDetails(null);
                          setUtr("");
                          setPayerUpiId("");
                          submitPayment.reset();
                          startPayment.mutate(fee);
                        }}
                      >
                        <Smartphone className="mr-1.5 h-4 w-4" />
                        Pay by UPI
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <p className="text-xs text-slate-400">
        Direct school UPI payments are verified manually by school accounts with zero gateway commission.
      </p>
    </div>
  );
}
