import { Attendance, Fee, Student, ExamResult } from "../models/index.js";
import { Request, Response, NextFunction } from "express";
import { ObjectIdSchema } from "@school-erp/shared";
import { generateExcelFile } from "../services/excel.js";
import { getTenantId } from "../utils/tenant.js";
import { AppError } from "../utils/errors.js";
import { parseCalendarDate, addCalendarDays } from "../utils/calendarDate.js";
import { computeEffectiveFeeStatus } from "../services/feeStatus.js";
import { getFeeDefaulters, getFeeLedgerSummary, getPaymentReconciliationExceptions } from "../services/feeOperationsReportService.js";

function optionalObjectId(value: unknown, label: string): string | undefined {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return undefined;
  const parsed = ObjectIdSchema.safeParse(raw);
  if (!parsed.success) throw AppError.badRequest(`Invalid ${label}`);
  return parsed.data;
}

export async function exportManagementReport(req: Request, res: Response, next: NextFunction) {
  try {
    const schoolId = getTenantId(req);
    const type = String(req.query.type ?? "students");
    let rows: Record<string, unknown>[];
    if (type === "students") {
      const data = await Student.find({ schoolId }).populate("classId sectionId").sort({ admissionNo: 1 }).lean();
      rows = data.map((s: any) => ({ admissionNo: s.admissionNo, firstName: s.firstName, lastName: s.lastName, class: s.classId?.displayName ?? s.classId?.name ?? "", section: s.sectionId?.name ?? "", status: s.status, phone: s.phone, admissionDate: s.admissionDate }));
    } else if (type === "fees") {
      const now = new Date();
      const data = await Fee.find({ schoolId }).populate("studentId feeStructureId").sort({ createdAt: -1 }).lean();
      rows = data.map((f: any) => ({ admissionNo: f.studentId?.admissionNo ?? "", student: [f.studentId?.firstName, f.studentId?.lastName].filter(Boolean).join(" "), feeType: f.feeStructureId?.feeType ?? "", amount: f.amount, discount: f.discount, fine: f.fine, totalDue: f.totalDue, paidAmount: f.paidAmount, balance: f.balance, status: computeEffectiveFeeStatus(f.status, f.feeStructureId?.dueDate, f.balance, now), academicYear: f.academicYear }));
    } else if (type === "fee-defaulters") {
      const result = await getFeeDefaulters({ schoolId, page: 1, limit: 100000, classId: optionalObjectId(req.query.classId, "classId"), sectionId: optionalObjectId(req.query.sectionId, "sectionId"), feeHeadId: optionalObjectId(req.query.feeHeadId, "feeHeadId"), academicYear: optionalObjectId(req.query.academicYear, "academicYear"), agingBucket: String(req.query.agingBucket || "") || undefined, asOf: String(req.query.asOf || "") || undefined });
      rows = result.data.map((item: any) => ({ admissionNo: item.student?.admissionNo ?? "", student: [item.student?.firstName, item.student?.lastName].filter(Boolean).join(" "), class: item.class?.displayName ?? item.class?.name ?? "", section: item.section?.name ?? "", feeHead: item.feeHead?.name ?? item.label ?? "", dueDate: item.dueDate, totalDue: item.totalDue, paidAmount: item.paidAmount, balance: item.balance, daysOverdue: item.daysOverdue, agingBucket: item.agingBucket }));
    } else if (type === "fee-ledger") {
      const result = await getFeeLedgerSummary({ schoolId, classId: optionalObjectId(req.query.classId, "classId"), sectionId: optionalObjectId(req.query.sectionId, "sectionId"), feeHeadId: optionalObjectId(req.query.feeHeadId, "feeHeadId"), academicYear: optionalObjectId(req.query.academicYear, "academicYear"), startDate: String(req.query.startDate || "") || undefined, endDate: String(req.query.endDate || "") || undefined });
      rows = result.byHead.map((item: any) => ({ feeHead: item.feeHead?.name ?? item._id?.toString() ?? "", code: item.feeHead?.code ?? "", items: item.items, amount: item.amount, discount: item.discount, fine: item.fine, totalDue: item.totalDue, paid: item.paid, balance: item.balance }));
    } else if (type === "reconciliation-exceptions") {
      const result = await getPaymentReconciliationExceptions({ schoolId, page: 1, limit: 100000, startDate: String(req.query.startDate || "") || undefined, endDate: String(req.query.endDate || "") || undefined });
      rows = result.data.map((item: any) => ({ paymentId: item._id?.toString() ?? "", studentId: item.studentId?.toString() ?? "", feeId: item.feeId?.toString() ?? "", receiptNo: item.receiptNo, amount: item.amount, allocatedAmount: item.allocatedAmount, difference: item.difference, mode: item.mode, transactionId: item.transactionId, date: item.date }));
    } else if (type === "attendance") {
      const startDate = String(req.query.startDate || "");
      const endDate = String(req.query.endDate || "");
      const classId = optionalObjectId(req.query.classId, "classId");
      const sectionId = optionalObjectId(req.query.sectionId, "sectionId");
      if (!startDate || !endDate || !classId || !sectionId) throw AppError.badRequest("startDate, endDate, classId and sectionId are required for the attendance export");
      const start = parseCalendarDate(startDate);
      const endExclusive = addCalendarDays(parseCalendarDate(endDate), 1);
      const filter: any = { schoolId, classId, sectionId, date: { $gte: start, $lt: endExclusive } };
      const data = await Attendance.find(filter).populate("classId sectionId").sort({ date: -1 }).lean();
      rows = data.map((a: any) => {
        const records = a.records ?? [];
        const statuses = records.reduce((acc: Record<string, number>, r: any) => { acc[r.status] = (acc[r.status] ?? 0) + 1; return acc; }, {});
        return { date: a.date, class: a.classId?.displayName ?? a.classId?.name ?? "", section: a.sectionId?.name ?? "", present: statuses.present ?? 0, absent: statuses.absent ?? 0, late: statuses.late ?? 0, halfDay: statuses.half_day ?? 0, onLeave: statuses.on_leave ?? 0, total: records.length, lifecycle: a.lifecycle ?? "" };
      });
    } else if (type === "results") {
      const examId = optionalObjectId(req.query.examId, "examId");
      const classId = optionalObjectId(req.query.classId, "classId");
      const sectionId = optionalObjectId(req.query.sectionId, "sectionId");
      if (!examId) throw AppError.badRequest("examId is required for the results export");
      const filter: any = { schoolId, examId, status: "published" };
      if (classId) filter.classId = classId;
      if (sectionId) filter.sectionId = sectionId;
      const results = await ExamResult.find(filter).populate("examId studentId classId sectionId marks.subjectId").sort({ createdAt: -1 }).lean();
      rows = results.map((r: any) => {
        const marks = (r.marks ?? []).map((m: any) => ({ subject: m.subjectId?.name ?? "", maxMarks: m.value !== undefined && !m.absent ? (r.examId?.subjects as any[])?.find((s: any) => s.subjectId?.toString() === m.subjectId?.toString())?.maxMarks ?? 0 : 0, obtained: m.absent ? "Absent" : m.value, grade: m.absent ? "Absent" : (r.examId?.subjects as any[])?.find((s: any) => s.subjectId?.toString() === m.subjectId?.toString())?.passMarks !== undefined && m.value < (r.examId?.subjects as any[])?.find((s: any) => s.subjectId?.toString() === m.subjectId?.toString())?.passMarks ? "Fail" : "Pass" }));
        return { admissionNo: r.studentId?.admissionNo ?? "", student: [r.studentId?.firstName, r.studentId?.lastName].filter(Boolean).join(" "), class: r.classId?.displayName ?? r.classId?.name ?? "", section: r.sectionId?.name ?? "", exam: r.examId?.name ?? "", totalMarks: r.totalMarks, obtainedMarks: r.obtainedMarks, percentage: r.percentage, grade: r.grade, outcome: r.result, marks: JSON.stringify(marks) };
      });
    } else {
      return res.status(400).json({ error: "unsupported report type" });
    }
    const buffer = await generateExcelFile(rows, type.charAt(0).toUpperCase() + type.slice(1));
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename=${type}-report.xlsx`);
    res.send(buffer);
  } catch (error) { next(error); }
}
