import mongoose from "mongoose";
import { BankTransaction, PaymentOrder } from "../models/index.js";
import { settleUpiPaymentOrder } from "./upiPaymentService.js";
import { createAuditLog } from "./auditLog.js";
import { AppError } from "../utils/errors.js";

type StatementRow = { utr: string; amount: number; date: string; payerUpiId?: string };

export async function importAndReconcileBankTransactions(schoolId: string, transactions: StatementRow[], actorId: string) {
  const results = [];
  for (const transaction of transactions) {
    const utr = transaction.utr.trim().toUpperCase();
    const date = new Date(transaction.date);
    // Keep the statement row available for manual resolution if settlement fails.
    const record = await BankTransaction.findOneAndUpdate({ schoolId, utr }, {
      $setOnInsert: { schoolId, utr, amount: transaction.amount, date, payerUpiId: transaction.payerUpiId,
        source: "manual_import", status: "unmatched", importedBy: actorId, importedAt: new Date() }
    }, { upsert: true, new: true, runValidators: true });
    const bankTransactionId = record._id.toString();
    if (Math.round(record.amount * 100) !== Math.round(transaction.amount * 100)) {
      results.push({ utr, bankTransactionId, result: "match_failed", message: "Reference already exists with a different amount" });
      continue;
    }
    try {
      results.push(await mongoose.connection.transaction(async session => {
        const statement = await BankTransaction.findOne({ schoolId, _id: record._id }).session(session);
        if (!statement) throw AppError.notFound("Bank transaction not found");
        if (statement.status === "matched" || statement.status === "ignored") {
          return { utr, bankTransactionId, result: statement.status === "matched" ? "already_matched" : "ignored", orderId: statement.matchedOrderId?.toString() };
        }
        const exact = await PaymentOrder.findOne({ schoolId, utr, status: { $in: ["pending", "paid", "partially_refunded", "refunded"] } }).session(session);
        if (exact && Math.round(exact.amount * 100) === Math.round(statement.amount * 100)) {
          if (exact.status === "pending") await settleUpiPaymentOrder(schoolId, exact._id.toString(), actorId, true, undefined, session);
          statement.status = "matched";
          statement.matchedOrderId = exact._id;
          statement.candidateOrderIds = [exact._id];
          await statement.save({ session });
          await createAuditLog({ userId: actorId, schoolId, action: "BANK_TRANSACTION_MATCHED", entity: "BankTransaction", entityId: bankTransactionId, after: { utr, orderId: exact._id, amount: statement.amount }, session });
          return { utr, bankTransactionId, result: "auto_verified", orderId: exact._id.toString() };
        }
        const candidates = exact ? [] : await PaymentOrder.find({ schoolId, status: "pending", amount: statement.amount,
          submittedAt: { $gte: new Date(+statement.date - 86400000), $lte: new Date(+statement.date + 86400000) },
          ...(statement.payerUpiId ? { payerUpiId: statement.payerUpiId } : {})
        }).select("_id").session(session).lean();
        statement.candidateOrderIds = candidates.map(candidate => candidate._id);
        statement.status = candidates.length > 1 ? "ambiguous" : "unmatched";
        await statement.save({ session });
        return { utr, bankTransactionId, result: statement.status, candidates: statement.candidateOrderIds.map(String) };
      }));
    } catch (error) {
      results.push({ utr, bankTransactionId, result: "match_failed", message: error instanceof Error ? error.message : "Settlement failed" });
    }
  }
  return results;
}
