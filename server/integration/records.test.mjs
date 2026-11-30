import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { before, after, test } from "node:test";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

// Run with node --import tsx --test server/integration/records.test.mjs against a local replica set.
const uri = new URL(process.env.E2E_MONGODB_URI || "mongodb://127.0.0.1:27017/?replicaSet=rs0");
assert.ok(["localhost", "127.0.0.1"].includes(uri.hostname), "Use a local replica set");
uri.pathname = "/erp_test_" + randomUUID().replaceAll("-", "");
Object.assign(process.env, {
  NODE_ENV: "test",
  MONGODB_URI: uri.href,
  JWT_SECRET: randomUUID(),
  JWT_REFRESH_SECRET: randomUUID(),
  CORS_ORIGIN: "http://localhost",
});
const oid = (id) => new mongoose.Types.ObjectId(id);
const school = "67e000000000000000000001",
  year = "67e000000000000000000011",
  klass = "67e000000000000000000021";
const section = "67e000000000000000000031",
  student = "67e000000000000000000051",
  peer = "67e000000000000000000052";
const subject = new mongoose.Types.ObjectId(),
  structure = new mongoose.Types.ObjectId(),
  head = new mongoose.Types.ObjectId();
let listener, base;
before(async () => {
  execFileSync(
    process.execPath,
    [fileURLToPath(new URL("../scripts/seed-e2e-fixtures.mjs", import.meta.url))],
    {
      env: {
        ...process.env,
        E2E_FIXTURE_SEED_ENABLED: "true",
        E2E_MONGODB_URI: uri.href,
        E2E_FIXTURE_PASSWORD: randomUUID(),
      },
    },
  );
  await mongoose.connect(uri.href);
  const payments = mongoose.connection.db.collection("payments");
  await payments.createIndex({ schoolId: 1, transactionId: 1 }, { unique: true, sparse: true });
  const migrate = () =>
    execFileSync(
      process.execPath,
      [fileURLToPath(new URL("../scripts/migrate-optional-payment-indexes.mjs", import.meta.url))],
      { env: process.env },
    );
  migrate();
  migrate();
  const indexes = await payments.indexes();
  assert.ok(indexes.some((index) => index.name === "schoolId_transactionId_when_present"));
  assert.ok(!indexes.some((index) => index.name === "schoolId_1_transactionId_1"));
  const { default: app } = await import("../src/app.ts");
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  const db = mongoose.connection.db;
  await db
    .collection("subjects")
    .insertOne({ _id: subject, schoolId: oid(school), name: "Maths", classIds: [oid(klass)] });
  await db
    .collection("feeheads")
    .insertOne({ _id: head, schoolId: oid(school), name: "Tuition", isActive: true });
  await db
    .collection("feestructures")
    .insertOne({
      _id: structure,
      schoolId: oid(school),
      academicYear: oid(year),
      classId: oid(klass),
      feeHeadId: head,
      feeType: "monthly",
      amount: 100,
      status: "active",
    });
  listener = app.listen(0, "127.0.0.1");
  await once(listener, "listening");
  base = "http://127.0.0.1:" + listener.address().port + "/api/v1";
});
after(async () => {
  if (listener) await new Promise((resolve) => listener.close(resolve));
  if (mongoose.connection.name === uri.pathname.slice(1)) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
async function api(
  method,
  path,
  data,
  expected = 200,
  role = path.startsWith("/fees/payments") ? "accountant" : "principal",
) {
  const userId = {
    principal: "67e000000000000000000041",
    student: "67e000000000000000000043",
    accountant: "67e000000000000000000048",
  }[role];
  const token = jwt.sign(
    { role, userId, schoolId: school, email: role + "@example.com" },
    process.env.JWT_SECRET,
  );
  const res = await fetch(base + path, {
    method,
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: data && JSON.stringify(data),
  });
  const body = await res.json();
  assert.equal(res.status, expected, method + " " + path + " " + JSON.stringify(body));
  return body;
}
test("a locked register survives a rejected bulk correction and student history only returns their row", async () => {
  const entry = {
    date: "2026-11-05",
    classId: klass,
    sectionId: section,
    records: [
      { studentId: student, status: "late" },
      { studentId: peer, status: "absent" },
    ],
  };
  const { attendance } = await api("POST", "/attendance", entry, 201);
  await api("POST", "/attendance/" + attendance._id + "/lock", {});
  await api("POST", "/attendance/bulk", { entries: [{ ...entry, date: "2026-11-06" }, entry] }, 409);
  const history = await api("GET", "/attendance/student/" + student, undefined, 200, "student");
  assert.equal(history.attendance.length, 1);
  assert.deepEqual(
    history.attendance[0].records.map((row) => row.studentId),
    [student],
  );
  assert.equal(history.attendance[0].lifecycle, "LOCKED");
  await api("POST", "/attendance/" + attendance._id + "/correction-request", { reason: "Update register" });
  await api("POST", "/attendance/" + attendance._id + "/correct", { records: [{ studentId: student, status: "present" }, { studentId: peer, status: "present" }], reason: "Verified register" });
  const pending = mongoose.connection.db.collection("notificationevents");
  assert.equal(await pending.countDocuments({ "payload.attendanceId": attendance._id, status: "pending" }), 0);

});
test("draft marks remain private, bulk publication and corrections update the published result", async () => {
  const subjectId = subject.toString();
  const { exam } = await api(
    "POST",
    "/exams",
    {
      name: "Term one",
      examType: "final",
      academicYearId: year,
      classId: klass,
      startDate: "2026-11-01",
      endDate: "2026-11-05",
      subjects: [{ subjectId, maxMarks: 50, passMarks: 20 }],
      gradeRules: [
        { grade: "F", minPercentage: 0, maxPercentage: 39.99 },
        { grade: "P", minPercentage: 40, maxPercentage: 100 },
      ],
    },
    201,
  );
  const entry = { studentId: student, marks: [{ subjectId, value: 30 }] };
  const { result } = await api("PUT", "/exams/" + exam._id + "/results", entry);
  await api("GET", "/exams/results/" + result._id, undefined, 404, "student");
  const publication = await api("POST", "/exams/bulk-publish", { examIds: [exam._id] });
  assert.equal(publication.published, 1);
  await api("PUT", "/exams/" + exam._id + "/results", entry, 409);
  await api("PATCH", "/exams/" + exam._id + "/results/correct", {
    studentId: student,
    subjectId,
    value: 10,
    reason: "Clerical correction",
  });
  const updated = await api("GET", "/exams/results/" + result._id, undefined, 200, "student");
  assert.deepEqual(
    [updated.result.percentage, updated.result.grade, updated.result.result],
    [20, "F", "fail"],
  );
});
test("itemized generation, adjustments, collection and fractional refunds keep both balances equal", async () => {
  await api("POST", "/fees/generate", { classId: klass, academicYear: year }, 200);
  const summary = await api("GET", "/reports/fee-ledger");
  assert.equal(summary.totals.totalDue, 200);
  const generate = () => api("POST", "/fees/generate/itemized", { classId: klass, academicYear: year });
  assert.equal((await generate()).generated.items, 2);
  assert.equal((await generate()).generated.items, 0);
  const items = () => api("GET", "/fees/student/" + student + "/items");
  const [item] = (await items()).data;
  const feeId = item.feeId._id;
  await api("PATCH", "/fees/items/" + item._id + "/adjust", {
    type: "discount",
    amount: 10,
    reason: "Sibling concession",
  });
  const collection = {
    feeId,
    studentId: student,
    amount: 0.3,
    mode: "cash",
    date: new Date().toISOString(),
    idempotencyKey: "fixture-payment",
  };
  const { payment } = await api("POST", "/fees/payments", collection);
  assert.equal((await api("POST", "/fees/payments", collection)).payment._id, payment._id);
  for (const amount of [0.1, 0.2])
    await api("POST", "/fees/payments/" + payment._id + "/reverse", {
      type: "refund",
      amount,
      reason: "Return payment",
    });
  await api("POST", "/fees/payments/" + payment._id + "/allocate", {});
  const [final] = (await items()).data;
  assert.deepEqual(
    [final.balance, final.feeId.balance, final.paidAmount, final.feeId.paidAmount],
    [90, 90, 0, 0],
  );
});

test("UPI rejection persists and concurrent verification settles an order once", async () => {
  await api("POST", "/fees/generate/itemized", { classId: klass, academicYear: year });
  const {
    data: [item],
  } = await api("GET", "/fees/student/" + peer + "/items");
  const create = async (key) =>
    (
      await api(
        "POST",
        "/fees/payments/orders",
        { feeId: item.feeId._id, amount: 99.99, idempotencyKey: key },
        201,
      )
    ).order._id;
  const rejected = await create("fixture-upi-rejected");
  const approved = await create("fixture-upi-approved");
  const orderUrl = (id) => "/fees/payments/orders/" + id;
  await api("POST", orderUrl(rejected) + "/submit", { utr: "FIXTURE01" }, 202);
  await api("POST", orderUrl(rejected) + "/verify", { approved: false, reason: "Reference unconfirmed" });
  assert.equal(
    (await mongoose.connection.db.collection("paymentorders").findOne({ _id: oid(rejected) })).status,
    "failed",
  );
  await api("POST", orderUrl(approved) + "/submit", { utr: "FIXTURE02" }, 202);
  const statement = (utr) =>
    api("POST", "/fees/payments/reconciliation/import", {
      transactions: [{ utr, amount: 99.99, date: new Date().toISOString() }],
    });
  const suggestion = await statement("DIFFERENT01");
  assert.equal(suggestion.results[0].result, "unmatched");
  assert.deepEqual(suggestion.results[0].candidates, [approved]);
  const verify = () => api("POST", orderUrl(approved) + "/verify", { approved: true });
  await Promise.all([verify(), verify()]);
  assert.equal((await statement("FIXTURE02")).results[0].result, "auto_verified");
  assert.equal((await statement("FIXTURE02")).results[0].result, "already_matched");
  const {
    data: [updated],
  } = await api("GET", "/fees/student/" + peer + "/items");
  assert.deepEqual([updated.balance, updated.feeId.balance, updated.feeId.status], [0.01, 0.01, "partial"]);
  assert.equal(
    await mongoose.connection.db.collection("payments").countDocuments({ transactionId: "FIXTURE02" }),
    1,
  );
  const ledger = mongoose.connection.db.collection("payments");
  const upi = await ledger.findOne({ transactionId: "FIXTURE02" });
  for (const [amount, status] of [[10, "partially_refunded"], [89.99, "refunded"]]) {
    await api("POST", "/fees/payments/" + upi._id + "/reverse", { type: "refund", amount, reason: "Fixture refund" });
    const order = await mongoose.connection.db.collection("paymentorders").findOne({ _id: oid(approved) });
    assert.equal(order.status, status);
  }

});
