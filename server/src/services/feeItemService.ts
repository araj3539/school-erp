import { FeeStatus } from "@school-erp/shared";
import mongoose from "mongoose";
import { FeeItem, Fee, FeeHead } from "../models/index.js";
import { AppError } from "../utils/errors.js";
import { createAuditLog } from "./auditLog.js";

export async function listStudentFeeItems(schoolId: string, studentId: string, academicYear?: string) {
  const query: any = { schoolId, studentId };
  if (academicYear) query.academicYear = academicYear;
  return FeeItem.find(query).populate("feeHeadId feeId").sort({ dueDate: 1, createdAt: 1 }).lean();
}

export async function createFeeItem(
  schoolId: string,
  data: {
    studentId: string;
    feeId: string;
    feeHeadId: string;
    label: string;
    amount: number;
    dueDate?: string;
  },
  actorId: string,
) {
  return mongoose.connection.transaction(async (session) => {
    const fee = await Fee.findOne({ _id: data.feeId, schoolId, studentId: data.studentId }).session(session);
    if (!fee) throw AppError.badRequest("Fee must belong to the selected student and school");
    const head = await FeeHead.exists({ _id: data.feeHeadId, schoolId, isActive: true }).session(session);
    if (!head) throw AppError.badRequest("Fee head must belong to the same school and be active");
    if (fee.paidAmount > 0) throw AppError.conflict("Itemize the fee before collecting payments");
    const existing = await FeeItem.find({ schoolId, feeId: fee._id })
      .select("totalDue amount")
      .session(session)
      .lean();
    const cents = (value: number) => Math.round(value * 100);
    if (
      existing.reduce((sum, item) => sum + cents(item.totalDue), cents(data.amount)) > cents(fee.totalDue) ||
      existing.reduce((sum, item) => sum + cents(item.amount), cents(data.amount)) > cents(fee.amount)
    ) {
      throw AppError.conflict("Fee item breakdown exceeds the billed amount");
    }
    fee.stateRevision = (fee.stateRevision ?? 0) + 1;
    await fee.save({ session });
    const [item] = await FeeItem.create(
      [
        {
          ...data,
          schoolId,
          academicYear: fee.academicYear,
          discount: 0,
          fine: 0,
          totalDue: data.amount,
          paidAmount: 0,
          balance: data.amount,
          status: data.amount === 0 ? "waived" : "pending",
        },
      ],
      { session },
    );
    await createAuditLog({
      userId: actorId,
      schoolId,
      session,
      action: "CREATE",
      entity: "FeeItem",
      entityId: item._id.toString(),
      after: item.toObject() as any,
    });
    return item;
  });
}

export async function adjustFeeItem(
  schoolId: string,
  itemId: string,
  actorId: string,
  input: {
    type: "discount" | "waiver" | "surcharge" | "amount_override";
    amount?: number;
    percent?: number;
    reason: string;
  },
) {
  const session = await mongoose.startSession();
  try {
    let result: any;
    await session.withTransaction(async () => {
      const item = await FeeItem.findOne({ _id: itemId, schoolId }).session(session);
      if (!item) throw AppError.notFound("Fee item not found");
      const before = item.toObject();
      if (item.paidAmount > 0 && input.type !== "surcharge")
        throw AppError.conflict(
          "Paid or partially paid fee items require a controlled credit/refund workflow",
        );
      const value =
        Math.round(
          (input.percent !== undefined ? item.amount * (input.percent / 100) : (input.amount ?? 0)) * 100,
        ) / 100;
      if (!Number.isFinite(value) || value < 0)
        throw AppError.badRequest("Adjustment amount must be a valid non-negative number");
      let discount = item.discount;
      let amount = item.amount;
      if (input.type === "discount" || input.type === "waiver")
        discount = Math.round((discount + value) * 100) / 100;
      if (input.type === "amount_override") amount = value;
      if (input.type === "surcharge") amount = Math.round((amount + value) * 100) / 100;
      if (discount > amount) throw AppError.badRequest("Discount cannot exceed the fee item amount");
      const totalDue = Math.round((amount - discount + item.fine) * 100) / 100;
      if (totalDue < 0) throw AppError.badRequest("Fee item total cannot be negative");
      const nextBalance = Math.round((totalDue - item.paidAmount) * 100) / 100;
      if (nextBalance < 0) throw AppError.conflict("Adjustment would invalidate collected payment history");
      item.amount = amount;
      item.discount = discount;
      item.totalDue = totalDue;
      item.balance = Math.max(0, nextBalance);
      item.status =
        item.balance === 0
          ? totalDue === 0
            ? "waived"
            : "paid"
          : item.paidAmount > 0
            ? "partial"
            : "pending";
      item.adjustments.push({
        type: input.type,
        amount: value,
        reason: input.reason,
        actorId: new mongoose.Types.ObjectId(actorId),
        createdAt: new Date(),
      });
      const fee = await Fee.findOne({ _id: item.feeId, studentId: item.studentId, schoolId }).session(
        session,
      );
      if (!fee) throw AppError.conflict("Parent fee is missing");
      const round = (n: number) => Math.round(n * 100) / 100;
      fee.amount = round(fee.amount + amount - before.amount);
      fee.discount = round(fee.discount + discount - before.discount);
      fee.totalDue = round(fee.amount - fee.discount + fee.fine);
      fee.balance = round(fee.totalDue - fee.paidAmount);
      if (fee.balance < 0 || fee.discount > fee.amount)
        throw AppError.conflict("Adjustment conflicts with the parent fee ledger");
      fee.status =
        fee.balance === 0
          ? fee.totalDue === 0
            ? FeeStatus.WAIVED
            : FeeStatus.PAID
          : fee.paidAmount > 0
            ? FeeStatus.PARTIAL
            : FeeStatus.PENDING;
      fee.stateRevision = (fee.stateRevision ?? 0) + 1;
      await fee.save({ session });
      await item.save({ session });
      await createAuditLog({
        userId: actorId,
        schoolId,
        session,
        action: "FEE_ITEM_ADJUST",
        entity: "FeeItem",
        entityId: item._id.toString(),
        before: before as any,
        after: item.toObject() as any,
      });
      result = item;
    });
    return result;
  } finally {
    await session.endSession();
  }
}
