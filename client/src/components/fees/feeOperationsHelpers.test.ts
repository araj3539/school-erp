import { describe, expect, it } from "vitest";
import {
  computeAllocationSummary,
  extractApiError,
  parseBankStatementInput,
  planFifoAllocationDraft,
  summarizePolicyProposal,
} from "./feeOperationsHelpers";

describe("fee operations and allocation helpers", () => {
  it("parses CSV and JSON bank statements and catches malformed rows", () => {
    const csv = "utr,amount,date,payerUpiId\nUTR123456,2500.5,2026-12-12,parent@okaxis\nUTR999888,1200,2026-12-13";
    const parsedCsv = parseBankStatementInput(csv);
    expect(parsedCsv.errors).toEqual([]);
    expect(parsedCsv.rows).toEqual([
      { utr: "UTR123456", amount: 2500.5, date: "2026-12-12T00:00:00.000Z", payerUpiId: "parent@okaxis" },
      { utr: "UTR999888", amount: 1200, date: "2026-12-13T00:00:00.000Z" },
    ]);

    const invalid = parseBankStatementInput("bad, -10, not-a-date");
    expect(invalid.rows).toEqual([]);
    expect(invalid.errors).toHaveLength(1);

    const parsedJson = parseBankStatementInput('[{"utr":"ABC987654","amount":5000,"date":"2026-12-12T10:00:00.000Z"}]');
    expect(parsedJson.errors).toEqual([]);
    expect(parsedJson.rows[0].amount).toBe(5000);
  });

  it("computes allocation budget accurately across allocations and reversals", () => {
    const summary = computeAllocationSummary(5000, [
      { amount: 3000, type: "allocation" },
      { amount: 1000, type: "allocation" },
      { amount: 500, type: "reversal" },
    ]);
    expect(summary).toEqual({
      netAllocated: 3500,
      remainingBudget: 1500,
      isFullyAllocated: false,
    });

    const full = computeAllocationSummary(2000, [{ amount: 2000, type: "allocation" }]);
    expect(full.isFullyAllocated).toBe(true);
    expect(full.remainingBudget).toBe(0);
  });

  it("plans FIFO drafts within remaining payment budget", () => {
    const draft = planFifoAllocationDraft(3200, [
      { _id: "i1", balance: 2000 },
      { _id: "i2", balance: 0 },
      { _id: "i3", balance: 1500 },
      { _id: "i4", balance: 900 },
    ]);
    expect(draft).toEqual({ i1: 2000, i3: 1200 });
  });

  it("summarizes policy change proposals cleanly and extracts backend errors", () => {
    const heads = new Map([["h1", "Tuition Fee (TUI)"]]);
    const summary = summarizePolicyProposal(
      {
        feeType: "monthly",
        feeHeadId: "h1",
        amount: 4500,
        dueDate: "2026-12-20T00:00:00.000Z",
        lateFeePolicy: { enabled: true, graceDays: 5, valueType: "fixed", value: 150 },
      },
      heads,
    );
    expect(summary).toEqual([
      { label: "Fee type", value: "monthly" },
      { label: "Fee head", value: "Tuition Fee (TUI)" },
      { label: "Amount", value: "₹4,500" },
      { label: "Due date", value: "2026-12-20" },
      { label: "Late fee", value: "150 ₹ after 5d grace" },
    ]);

    expect(extractApiError({ response: { data: { error: "Bank conflict" } } }, "Fallback")).toBe("Bank conflict");
    expect(extractApiError({}, "Fallback")).toBe("Fallback");
  });
});
