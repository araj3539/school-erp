import mongoose from "mongoose";
import { BankTransaction, FeePolicyApproval, FeeStructure, PaymentOrder } from "../models/index.js";
import { settleUpiPaymentOrder } from "./upiPaymentService.js";
import { createAuditLog } from "./auditLog.js";
import { AppError } from "../utils/errors.js";

export async function listBankTransactions(schoolId: string, page = 1, limit = 25, status?: string) {
  const filter: Record<string, unknown> = { schoolId }; if (status) filter.status = status;
  const skip = (page - 1) * limit;
  const [data, total] = await Promise.all([BankTransaction.find(filter).populate("matchedOrderId candidateOrderIds").sort({ date: -1, _id: -1 }).skip(skip).limit(limit).lean(), BankTransaction.countDocuments(filter)]);
  return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

export async function resolveBankTransaction(schoolId: string, id: string, orderId: string, actorId: string) {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(async () => {
      const tx = await BankTransaction.findOne({ _id: id, schoolId }).session(session);
      if (!tx) throw AppError.notFound("Bank transaction not found");
      if (tx.status === "matched") throw AppError.conflict("Bank transaction is already matched");
      const order = await PaymentOrder.findOne({ _id: orderId, schoolId, status: "pending" }).session(session);
      if (!order) throw AppError.conflict("Selected payment order is not pending or belongs to another school");
      if (Math.round(order.amount * 100) !== Math.round(tx.amount * 100)) throw AppError.badRequest("Bank amount must exactly match the payment order amount");
      if (tx.candidateOrderIds.length && !tx.candidateOrderIds.some((x) => x.toString() === orderId)) throw AppError.badRequest("Selected order is not one of the reconciliation candidates");
      await settleUpiPaymentOrder(schoolId, orderId, actorId, true, undefined, session);
      tx.status = "matched";
      tx.matchedOrderId = new mongoose.Types.ObjectId(orderId);
      tx.candidateOrderIds = [new mongoose.Types.ObjectId(orderId)];
      await tx.save({ session });
      await createAuditLog({ userId: actorId, schoolId, action: "BANK_TRANSACTION_MATCHED", entity: "BankTransaction", entityId: id, after: { orderId, utr: tx.utr, amount: tx.amount, manual: true }, session });
      return tx.toObject();
    });
  } finally {
    await session.endSession();
  }
}

export async function ignoreBankTransaction(schoolId: string, id: string, actorId: string) {
  return mongoose.connection.transaction(async (session) => {
    const tx = await BankTransaction.findOne({ _id: id, schoolId }).session(session);
    if (!tx) throw AppError.notFound("Bank transaction not found");
    if (tx.status === "matched") throw AppError.conflict("Matched transactions cannot be ignored");
    tx.status = "ignored";
    await tx.save({ session });
    await createAuditLog({
      userId: actorId,
      schoolId,
      session,
      action: "BANK_TRANSACTION_IGNORED",
      entity: "BankTransaction",
      entityId: id,
      after: { utr: tx.utr },
    });
    return tx.toObject();
  });
}

export async function listFeePolicyApprovals(schoolId: string, status = "pending") {
  return FeePolicyApproval.find({ schoolId, status })
    .populate("feeStructureId requestedBy reviewedBy")
    .sort({ requestedAt: -1 })
    .lean();
}

export async function requestFeePolicyApproval(
  schoolId: string,
  feeStructureId: string,
  proposedChanges: Record<string, unknown>,
  actorId: string,
) {
  const structure = await FeeStructure.findOne({ _id: feeStructureId, schoolId }).lean();
  if (!structure) throw AppError.notFound("Fee structure not found");
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(async () => {
      const pending = await FeePolicyApproval.findOne({ schoolId, feeStructureId, status: "pending" })
        .session(session)
        .lean();
      if (pending) throw AppError.conflict("A fee policy approval is already pending");
      const approval = await FeePolicyApproval.create(
        [{ schoolId, feeStructureId, proposedChanges, requestedBy: actorId }],
        { session },
      );
      await createAuditLog({
        userId: actorId,
        schoolId,
        action: "FEE_POLICY_APPROVAL_REQUESTED",
        entity: "FeePolicyApproval",
        entityId: approval[0]._id.toString(),
        after: { feeStructureId, proposedChanges },
        session,
      });
      return approval[0].toObject();
    });
  } finally {
    await session.endSession();
  }
}

const ALLOWED_POLICY_FIELDS = new Set([
  "amount",
  "concessionPercent",
  "concessionAmount",
  "lateFeePolicy",
  "installments",
  "dueDate",
]);
const FORBIDDEN_POLICY_FIELDS = new Set([
  "schoolId",
  "classId",
  "academicYear",
  "feeType",
  "status",
  "_id",
  "id",
  "createdAt",
  "updatedAt",
]);

export async function reviewFeePolicyApproval(
  schoolId: string,
  id: string,
  actorId: string,
  approved: boolean,
  reason?: string,
) {
  return mongoose.connection.transaction(async (session) => {
    const approval = await FeePolicyApproval.findOne({ _id: id, schoolId, status: "pending" }).session(
      session,
    );
    if (!approval) throw AppError.notFound("Pending fee policy approval not found");
    if (approval.requestedBy.toString() === actorId)
      throw AppError.forbidden("Maker-checker requires a different reviewer");
    if (!approved && !reason?.trim()) throw AppError.badRequest("A rejection reason is required");
    if (approved) {
      const structure = await FeeStructure.findOne({
        _id: approval.feeStructureId,
        schoolId,
        status: { $ne: "archived" },
      }).session(session);
      if (!structure) throw AppError.notFound("Fee structure not found");
      const raw = approval.proposedChanges as Record<string, unknown> | undefined;
      const proposed: Record<string, unknown> = {};
      if (raw) {
        for (const [key, value] of Object.entries(raw)) {
          if (FORBIDDEN_POLICY_FIELDS.has(key))
            throw AppError.badRequest(`Field "${key}" cannot be changed through a fee policy approval`);
          if (ALLOWED_POLICY_FIELDS.has(key)) proposed[key] = value;
        }
      }
      Object.assign(structure, proposed);
      await structure.save({ session });
    }
    approval.status = approved ? "approved" : "rejected";
    approval.reviewedBy = new mongoose.Types.ObjectId(actorId);
    approval.reviewedAt = new Date();
    approval.reviewReason = reason?.trim();
    await approval.save({ session });
    await createAuditLog({
      userId: actorId,
      schoolId,
      session,
      action: approved ? "FEE_POLICY_APPROVED" : "FEE_POLICY_REJECTED",
      entity: "FeePolicyApproval",
      entityId: id,
      after: { approved, reason },
    });
    return approval;
  });
}
