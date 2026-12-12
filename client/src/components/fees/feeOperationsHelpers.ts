export interface ParsedBankStatementRow {
  utr: string;
  amount: number;
  date: string;
  payerUpiId?: string;
}

export interface FeeItemAllocatable {
  _id: string;
  feeId?: string | { _id?: string };
  label?: string;
  feeHeadId?: { _id?: string; name?: string; code?: string };
  dueDate?: string;
  totalDue: number;
  paidAmount: number;
  balance: number;
  status?: string;
}

export interface AllocationLedgerEntry {
  _id?: string;
  amount: number;
  type?: string;
  createdAt?: string;
  feeItemId?: { _id?: string; label?: string; balance?: number; totalDue?: number } | string;
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function extractApiError(error: unknown, fallback = "Operation failed. Please try again."): string {
  const err = error as
    | { response?: { data?: { message?: string; error?: string } }; message?: string }
    | undefined;
  return err?.response?.data?.message || err?.response?.data?.error || err?.message || fallback;
}

export function normalizeBankDate(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T00:00:00.000Z`;
  }
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function parseBankStatementInput(input: string): {
  rows: ParsedBankStatementRow[];
  errors: string[];
} {
  const trimmed = input.trim();
  if (!trimmed) return { rows: [], errors: [] };

  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      const rows: ParsedBankStatementRow[] = [];
      const errors: string[] = [];

      list.forEach((entry, idx) => {
        if (!entry || typeof entry !== "object") {
          errors.push(`Row ${idx + 1}: expected a JSON object.`);
          return;
        }
        const record = entry as Record<string, unknown>;
        const utr = String(record.utr || "").trim();
        const amount = Number(record.amount);
        const date = normalizeBankDate(String(record.date || ""));
        const payerUpiId = record.payerUpiId ? String(record.payerUpiId).trim() : undefined;

        if (!/^[A-Za-z0-9-]{6,35}$/.test(utr)) {
          errors.push(`Row ${idx + 1}: invalid UTR "${utr || "(empty)"}" (6-35 alphanumeric/hyphen chars).`);
          return;
        }
        if (!Number.isFinite(amount) || amount <= 0) {
          errors.push(`Row ${idx + 1}: amount must be positive.`);
          return;
        }
        if (!date) {
          errors.push(`Row ${idx + 1}: invalid date "${String(record.date || "")}".`);
          return;
        }
        rows.push({
          utr,
          amount: roundMoney(amount),
          date,
          ...(payerUpiId ? { payerUpiId } : {}),
        });
      });

      return { rows, errors };
    } catch {
      return { rows: [], errors: ["Invalid JSON syntax. Paste a valid JSON array or CSV rows."] };
    }
  }

  // Parse CSV / TSV lines: utr,amount,date,payerUpiId
  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const rows: ParsedBankStatementRow[] = [];
  const errors: string[] = [];

  lines.forEach((line, index) => {
    const parts = line.split(/[,\t]/).map((cell) => cell.trim().replace(/^"(.*)"$/, "$1"));
    if (index === 0 && parts[0]?.toLowerCase() === "utr") {
      return; // Skip CSV header row
    }
    const [utrRaw = "", amountRaw = "", dateRaw = "", payerRaw = ""] = parts;
    const amount = Number(amountRaw);
    const date = normalizeBankDate(dateRaw);

    if (!/^[A-Za-z0-9-]{6,35}$/.test(utrRaw)) {
      errors.push(`Line ${index + 1}: invalid UTR "${utrRaw || "(empty)"}".`);
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      errors.push(`Line ${index + 1}: invalid amount "${amountRaw}".`);
      return;
    }
    if (!date) {
      errors.push(`Line ${index + 1}: invalid date "${dateRaw}".`);
      return;
    }
    rows.push({
      utr: utrRaw,
      amount: roundMoney(amount),
      date,
      ...(payerRaw ? { payerUpiId: payerRaw } : {}),
    });
  });

  return { rows, errors };
}

export function computeAllocationSummary(paymentAmount: number, ledgerRows: AllocationLedgerEntry[]) {
  const netAllocated = roundMoney(
    ledgerRows.reduce(
      (sum, row) => sum + (row.type === "reversal" ? -Number(row.amount || 0) : Number(row.amount || 0)),
      0,
    ),
  );
  const clampedAllocated = Math.max(0, netAllocated);
  const remainingBudget = Math.max(0, roundMoney(paymentAmount - clampedAllocated));
  return {
    netAllocated: clampedAllocated,
    remainingBudget,
    isFullyAllocated: remainingBudget <= 0.009,
  };
}

export function planFifoAllocationDraft(
  remainingBudget: number,
  items: Array<{ _id: string; balance: number }>,
): Record<string, number> {
  let budget = Math.max(0, roundMoney(remainingBudget));
  const draft: Record<string, number> = {};

  for (const item of items) {
    if (budget <= 0.009) break;
    const balance = Math.max(0, roundMoney(Number(item.balance || 0)));
    if (balance <= 0) continue;
    const alloc = roundMoney(Math.min(budget, balance));
    if (alloc > 0) {
      draft[item._id] = alloc;
      budget = Math.max(0, roundMoney(budget - alloc));
    }
  }
  return draft;
}

export function summarizePolicyProposal(
  proposed: Record<string, unknown> | undefined,
  feeHeadNames?: Map<string, string>,
): Array<{ label: string; value: string }> {
  if (!proposed || typeof proposed !== "object") return [];
  const summary: Array<{ label: string; value: string }> = [];

  if (proposed.feeType) summary.push({ label: "Fee type", value: String(proposed.feeType).replace(/_/g, " ") });
  if (proposed.feeHeadId) {
    const id = String(proposed.feeHeadId);
    summary.push({ label: "Fee head", value: feeHeadNames?.get(id) || id });
  }
  if (proposed.amount !== undefined) summary.push({ label: "Amount", value: `₹${Number(proposed.amount).toLocaleString("en-IN")}` });
  if (proposed.dueDate) summary.push({ label: "Due date", value: String(proposed.dueDate).slice(0, 10) });
  if (proposed.status) summary.push({ label: "Status", value: String(proposed.status) });
  if (Number(proposed.concessionPercent || 0) > 0) {
    summary.push({ label: "Concession %", value: `${proposed.concessionPercent}%` });
  }
  if (Number(proposed.concessionAmount || 0) > 0) {
    summary.push({ label: "Concession ₹", value: `₹${Number(proposed.concessionAmount).toLocaleString("en-IN")}` });
  }
  if (Array.isArray(proposed.concessionRules) && proposed.concessionRules.length > 0) {
    summary.push({ label: "Concession rules", value: `${proposed.concessionRules.length} rule(s)` });
  }
  const late = proposed.lateFeePolicy as { enabled?: boolean; value?: number; valueType?: string; graceDays?: number } | undefined;
  if (late?.enabled) {
    summary.push({
      label: "Late fee",
      value: `${late.value ?? 0}${late.valueType === "percent" ? "%" : " ₹"} after ${late.graceDays ?? 0}d grace`,
    });
  }

  return summary;
}
