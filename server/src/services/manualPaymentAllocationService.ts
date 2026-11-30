import { getAllocationBudget } from "./paymentAllocationService.js";
import mongoose from "mongoose";
import { FeeItem, Payment, PaymentAllocation } from "../models/index.js";
import { createAuditLog } from "./auditLog.js";
import { AppError } from "../utils/errors.js";
export interface ManualAllocationRow {
  feeItemId: string;
  amount: number;
}
export async function allocatePaymentManually(
  schoolId: string,
  paymentId: string,
  rows: ManualAllocationRow[],
  actorId: string,
) {
  const session = await mongoose.startSession();
  try {
    let result: any;
    await session.withTransaction(async (tx) => {
      const payment = await Payment.findOne({ _id: paymentId, schoolId }).session(tx);
      if (!payment) throw AppError.notFound("Payment not found");
      const { netPayment, allocated: already } = await getAllocationBudget(schoolId, payment, tx);
      const requested = Math.round(rows.reduce((s, r) => s + r.amount, 0) * 100) / 100;
      if (!rows.length || rows.some((r) => !Number.isFinite(r.amount) || r.amount <= 0))
        throw AppError.badRequest("Allocation amounts must be positive");
      if (new Set(rows.map((r) => r.feeItemId)).size !== rows.length)
        throw AppError.badRequest("Each fee item may appear only once in a manual allocation");
      if (requested > netPayment - already + 0.009)
        throw AppError.badRequest("Manual allocation exceeds the payment's unallocated amount");
      const ids = rows.map((r) => r.feeItemId);
      const items = await FeeItem.find({
        schoolId,
        _id: { $in: ids },
        studentId: payment.studentId,
        feeId: payment.feeId,
        balance: { $gt: 0 },
      }).session(tx);
      const map = new Map(items.map((i) => [i._id.toString(), i]));
      for (const row of rows) {
        const item = map.get(row.feeItemId);
        if (!item)
          throw AppError.badRequest("Every fee item must belong to the same student's fee and school");
        if (row.amount > item.balance + 0.009)
          throw AppError.badRequest("Allocation exceeds the fee item balance");
        item.paidAmount = Math.round((item.paidAmount + row.amount) * 100) / 100;
        item.balance = Math.max(0, Math.round((item.totalDue - item.paidAmount) * 100) / 100);
        item.status = item.balance === 0 ? (item.totalDue === 0 ? "waived" : "paid") : "partial";
        await item.save({ session: tx });
        await PaymentAllocation.create(
          [
            {
              schoolId,
              paymentId: payment._id,
              feeItemId: item._id,
              amount: row.amount,
              type: "allocation",
              createdBy: new mongoose.Types.ObjectId(actorId),
            },
          ],
          { session: tx },
        );
      }
      result = {
        paymentId,
        previouslyAllocated: Math.round(already * 100) / 100,
        allocated: requested,
        unallocated: Math.round((netPayment - already - requested) * 100) / 100,
        rows,
      };
      await createAuditLog({
        userId: actorId,
        schoolId,
        action: "PAYMENT_MANUAL_ALLOCATED",
        entity: "Payment",
        entityId: paymentId,
        after: result,
        session: tx,
      });
    });
    return result;
  } finally {
    await session.endSession();
  }
}
