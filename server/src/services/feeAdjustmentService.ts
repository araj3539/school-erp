import mongoose from "mongoose";
import { Fee, FeeItem } from "../models/index.js";
import { AppError } from "../utils/errors.js";
import { createAuditLog } from "./auditLog.js";
import { FeeStatus } from "@school-erp/shared";

export async function adjustStudentFee(schoolId: string, feeId: string, actorId: string, input: { type: "discount" | "waiver" | "surcharge" | "amount_override"; amount?: number; percent?: number; reason: string }) {
  const session = await mongoose.startSession();
  try {
    let result: any;
    await session.withTransaction(async () => {
      const fee = await Fee.findOne({ _id: feeId, schoolId }).session(session);
      if (!fee) throw AppError.notFound("Fee not found");
      if (await FeeItem.exists({ schoolId, feeId }).session(session)) throw AppError.conflict("Adjust the fee items for an itemized fee");
      const before = fee.toObject();
      if (fee.paidAmount > 0 && input.type !== "surcharge") throw AppError.conflict("Paid or partially paid fees require a controlled credit/refund workflow");
      const value = Math.round((input.percent !== undefined ? fee.amount * (input.percent / 100) : input.amount ?? 0) * 100) / 100;
      if (!Number.isFinite(value) || value < 0) throw AppError.badRequest("Adjustment amount must be a valid non-negative number");
      let amount = fee.amount;
      let discount = fee.discount;
      if (input.type === "discount" || input.type === "waiver") discount += value;
      if (input.type === "amount_override") amount = value;
      if (input.type === "surcharge") amount += value;
      if (discount > amount) throw AppError.badRequest("Discount cannot exceed the fee amount");
      amount = Math.round(amount * 100) / 100;
      discount = Math.round(discount * 100) / 100;
      const totalDue = Math.round((amount - discount + fee.fine) * 100) / 100;
      if (totalDue < 0) throw AppError.badRequest("Fee total cannot be negative");
      const balance = Math.round((totalDue - fee.paidAmount) * 100) / 100;
      if (balance < 0) throw AppError.conflict("Adjustment would invalidate collected payment history");
      fee.amount = amount;
      fee.discount = discount;
      fee.totalDue = totalDue;
      fee.balance = balance;
      fee.status = balance < 0.009 ? (totalDue === 0 ? FeeStatus.WAIVED : FeeStatus.PAID) : fee.paidAmount > 0 ? FeeStatus.PARTIAL : FeeStatus.PENDING;
      fee.stateRevision = (fee.stateRevision ?? 0) + 1;
      await fee.save({ session });
      await createAuditLog({ userId: actorId, schoolId, session, action: "FEE_ADJUST", entity: "Fee", entityId: fee._id.toString(), before: before as any, after: { ...fee.toObject(), adjustment: input } as any });
      result = fee;
    });
    return result;
  } finally { await session.endSession(); }
}
