import mongoose, { Document, Schema, Types } from "mongoose";
import { Payment } from "../models/index.js";

export type PaymentReversalType = "reversal" | "refund";

export interface IPaymentReversal extends Document {
  paymentId: Types.ObjectId;
  schoolId: Types.ObjectId;
  amount: number;
  type: PaymentReversalType;
  reason: string;
  providerRefundId?: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
}

const PaymentReversalSchema = new Schema<IPaymentReversal>({
  paymentId: { type: Schema.Types.ObjectId, ref: "Payment", required: true },
  schoolId: { type: Schema.Types.ObjectId, ref: "School", required: true },
  amount: { type: Number, required: true, min: 0.01 },
  type: { type: String, enum: ["reversal", "refund"], required: true },
  reason: { type: String, required: true, minlength: 3, maxlength: 500 },
  providerRefundId: { type: String, maxlength: 150 },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });

PaymentReversalSchema.pre("validate", async function () {
  const payment = await Payment.findOne({ _id: this.paymentId, schoolId: this.schoolId }).select("_id amount").session(this.$session()).lean();
  if (!payment) throw new Error("Payment reversal must belong to the same school as the payment");
  const query = PaymentReversal.aggregate([
    { $match: { schoolId: new mongoose.Types.ObjectId(this.schoolId), paymentId: this.paymentId, _id: { $ne: this._id } } },
    { $group: { _id: null, total: { $sum: "$amount" } } }
  ]);
  const session = this.$session();
  if (session) query.session(session);
  const alreadyReversed = await query;
  const remaining = payment.amount - (alreadyReversed[0]?.total ?? 0);
  if (Math.round(this.amount * 100) > Math.round(remaining * 100)) throw new Error("Reversal amount exceeds remaining reversible amount");
});

PaymentReversalSchema.index({ schoolId: 1, paymentId: 1, createdAt: -1 });
PaymentReversalSchema.index({ schoolId: 1, createdAt: -1 });
PaymentReversalSchema.index({ schoolId: 1, providerRefundId: 1 }, { unique: true, partialFilterExpression: { providerRefundId: { $type: "string" } }, name: "schoolId_providerRefundId_when_present" });

export const PaymentReversal = mongoose.model<IPaymentReversal>("PaymentReversal", PaymentReversalSchema);
