import mongoose from "mongoose";
import { Fee, Payment, PaymentOrder, School } from "../models/index.js";
import { FeeStatus, PaymentMode, generateReceiptNumber } from "@school-erp/shared";
import { createAuditLog } from "./auditLog.js";
import { enqueuePaymentNotification } from "./notificationService.js";
import { allocatePaymentToItems } from "./paymentAllocationService.js";
import { assertPaymentOrderTransition } from "./paymentOrderStateMachine.js";
import { AppError } from "../utils/errors.js";

function money(value: number): number { return Math.round((value ?? 0) * 100) / 100; }

function paymentSettings(school: any): { upiVpa: string; upiName: string } {
  const settings = (school?.settings?.payments || {}) as Record<string, unknown>;
  const upiVpa = String(settings.upiVpa || "").trim();
  const upiName = String(settings.upiName || school?.name || "School").trim();
  if (!upiVpa) throw AppError.conflict("School UPI payment configuration is not available");
  if (!/^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+$/.test(upiVpa)) throw AppError.conflict("School UPI VPA configuration is invalid");
  return { upiVpa, upiName };
}

export function buildUpiPaymentLink(input: { vpa: string; name: string; amount: number; reference: string; note?: string }): string {
  const params = new URLSearchParams({ pa: input.vpa, pn: input.name, am: input.amount.toFixed(2), cu: "INR", tr: input.reference, tn: input.note || `Fee payment ${input.reference}` });
  return `upi://pay?${params.toString()}`;
}

export async function getUpiPaymentDetails(schoolId: string, orderId: string) {
  const [school, order] = await Promise.all([
    School.findById(schoolId).select("name settings").lean(),
    PaymentOrder.findOne({ _id: orderId, schoolId }).populate("feeId").lean(),
  ]);
  if (!school) throw AppError.notFound("School not found");
  if (!order) throw AppError.notFound("Payment order not found");
  if (["paid", "cancelled", "failed", "expired", "partially_refunded", "refunded"].includes(order.status)) throw AppError.conflict("This payment order is no longer payable");
  const { upiVpa, upiName } = paymentSettings(school);
  const upiUrl = buildUpiPaymentLink({ vpa: upiVpa, name: upiName, amount: order.amount, reference: order._id.toString(), note: `School fee ${order._id.toString().slice(-8).toUpperCase()}` });
  return { order, payee: { upiVpa, name: upiName }, upiUrl, qrPayload: upiUrl };
}

export async function submitUpiPayment(schoolId: string, orderId: string, utr: string, actorId: string, payerUpiId?: string) {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(async () => {
      const order = await PaymentOrder.findOne({ _id: orderId, schoolId }).session(session);
      if (!order) throw AppError.notFound("Payment order not found");
      assertPaymentOrderTransition(order.status, "pending");
      const existing = await PaymentOrder.findOne({ schoolId, utr: utr.toUpperCase() }).session(session).lean();
      if (existing && existing._id.toString() !== orderId) throw AppError.conflict("This UTR has already been submitted for another payment");
      order.utr = utr.toUpperCase();
      order.payerUpiId = payerUpiId?.trim().toLowerCase();
      order.submittedAt = new Date();
      order.rejectionReason = undefined;
      order.status = "pending";
      await order.save({ session });
      await createAuditLog({ userId: actorId, schoolId, action: "UPI_PAYMENT_SUBMITTED", entity: "PaymentOrder", entityId: order._id.toString(), after: { amount: order.amount, utr: order.utr, payerUpiId: order.payerUpiId }, session });
      return order.toObject();
    });
  } finally {
    await session.endSession();
  }
}

export async function settleUpiPaymentOrder(schoolId: string, orderId: string, verifierUserId: string, approved: boolean, reason?: string, session?: mongoose.ClientSession): Promise<Record<string, unknown>> {
  if (!session) {
    return mongoose.connection.transaction((tx): Promise<Record<string, unknown>> =>
      settleUpiPaymentOrder(schoolId, orderId, verifierUserId, approved, reason, tx));
  }
  const order = await PaymentOrder.findOne({ _id: orderId, schoolId }).session(session);
  if (!order) throw AppError.notFound("Payment order not found");
  if (order.status === "paid") { return order.toObject() as unknown as Record<string, unknown>; }
  assertPaymentOrderTransition(order.status, approved ? "paid" : "failed");
  if (order.status !== "pending" || !order.utr) throw AppError.conflict("Payment order is not awaiting UPI verification");
  if (!approved) {
    order.status = "failed";
    order.rejectionReason = reason || "UPI payment could not be verified";
    order.verifiedAt = new Date();
    order.verifiedBy = new mongoose.Types.ObjectId(verifierUserId);
    await order.save({ session });
    await createAuditLog({ userId: verifierUserId, schoolId, action: "UPI_PAYMENT_REJECTED", entity: "PaymentOrder", entityId: order._id.toString(), after: { utr: order.utr, reason: order.rejectionReason }, session });
    return order.toObject() as unknown as Record<string, unknown>;
  }
  const fee = await Fee.findOne({ _id: order.feeId, schoolId }).session(session);
  if (!fee) throw AppError.notFound("Fee for payment order was not found");
  if (money(order.amount) > money(fee.balance)) throw AppError.conflict("Payment exceeds the current fee balance; reconciliation is required");
  const duplicatePayment = await Payment.findOne({ schoolId, transactionId: order.utr }).session(session);
  if (duplicatePayment) throw AppError.conflict("This UTR is already recorded in the payment ledger");
  const payment = new Payment({
    feeId: order.feeId,
    studentId: order.studentId,
    schoolId,
    amount: order.amount,
    mode: PaymentMode.UPI,
    transactionId: order.utr,
    idempotencyKey: `upi-utr:${order.utr}`,
    receiptNo: generateReceiptNumber(),
    collectedBy: new mongoose.Types.ObjectId(verifierUserId),
    date: new Date(),
  });
  await payment.save({ session });
  fee.paidAmount = money(fee.paidAmount + order.amount);
  fee.balance = money(Math.max(0, fee.totalDue - fee.paidAmount));
  fee.status = fee.balance <= 0.009 ? FeeStatus.PAID : FeeStatus.PARTIAL;
  fee.stateRevision = (fee.stateRevision ?? 0) + 1;
  await fee.save({ session });
  await allocatePaymentToItems(schoolId, payment._id.toString(), verifierUserId, session);
  order.status = "paid";
  order.verifiedAt = new Date();
  order.verifiedBy = new mongoose.Types.ObjectId(verifierUserId);
  await order.save({ session });
  await createAuditLog({ userId: verifierUserId, schoolId, action: "UPI_PAYMENT_VERIFIED", entity: "PaymentOrder", entityId: order._id.toString(), after: { paymentId: payment._id.toString(), amount: payment.amount, utr: order.utr }, session });
  await createAuditLog({ userId: verifierUserId, schoolId, action: "CREATE", entity: "Payment", entityId: payment._id.toString(), after: { amount: payment.amount, feeId: payment.feeId.toString(), mode: payment.mode, transactionId: payment.transactionId }, session });
  await enqueuePaymentNotification(payment, session);
  return order.toObject() as unknown as Record<string, unknown>;
}

export async function reconcileBankTransactions(schoolId: string, transactions: Array<{ utr: string; amount: number; date: string; payerUpiId?: string }>, verifierUserId: string) {
  const { importAndReconcileBankTransactions } = await import("./bankReconciliationService.js");
  return importAndReconcileBankTransactions(schoolId, transactions, verifierUserId);
}
