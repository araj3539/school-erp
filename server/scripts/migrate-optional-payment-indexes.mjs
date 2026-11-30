import "dotenv/config";
import mongoose from "mongoose";

await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false });
try {
  for (const [collectionName, scope, field, legacyName] of [
    ["payments", "schoolId", "idempotencyKey", "schoolId_1_idempotencyKey_1"],
    ["payments", "schoolId", "transactionId", "schoolId_1_transactionId_1"],
    ["paymentreversals", "schoolId", "providerRefundId", "schoolId_1_providerRefundId_1"],
    ["paymentorders", "schoolId", "utr", "schoolId_1_utr_1"],
    ["saasinvoices", "provider", "providerPaymentId", "provider_1_providerPaymentId_1_unique"],
    ["subscriptions", "provider", "providerSubscriptionId", "provider_1_providerSubscriptionId_1_unique"],
  ]) {
    const collection = mongoose.connection.db.collection(collectionName);
    const keys = { [scope]: 1, [field]: 1 };
    const name = [scope, field, "when_present"].join("_");
    // Keep existing uniqueness enforced until MongoDB finishes building the replacement.
    await collection.createIndex(keys, { name, unique: true, partialFilterExpression: { [field]: { $type: "string" } } });
    const legacy = (await collection.indexes()).find(index => index.name === legacyName);
    if (legacy) {
      if (!legacy.sparse || !legacy.unique || JSON.stringify(legacy.key) !== JSON.stringify(keys)) {
        throw new Error("Unexpected legacy index definition: " + collectionName + "." + legacyName);
      }
      await collection.dropIndex(legacyName);
    }
    console.log(collectionName + "." + name + " ready");
  }
} finally {
  await mongoose.disconnect();
}
