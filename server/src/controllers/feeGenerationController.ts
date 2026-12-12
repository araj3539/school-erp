import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";
import { Types } from "mongoose";
import { Fee, FeeItem, FeeStructure, Student } from "../models/index.js";
import { calculateConcession } from "../services/feeStructureService.js";
import { createAuditLog } from "../services/auditLog.js";
import { AppError } from "../utils/errors.js";
import { getTenantId } from "../utils/tenant.js";
import { FeeStatus } from "@school-erp/shared";
const context = (req: Request) => {
  const schoolId = getTenantId(req);
  if (!req.user?.userId) throw AppError.forbidden("A school and authenticated user are required");
  return { schoolId, userId: req.user.userId };
};

const body = (req: Request) => {
  const { classId, academicYear } = req.body || {};
  if (!classId || !academicYear) throw AppError.badRequest("classId and academicYear are required");
  if (!Types.ObjectId.isValid(String(classId)) || !Types.ObjectId.isValid(String(academicYear))) throw AppError.badRequest("classId and academicYear must be valid identifiers");
  return { classId, academicYear };
};

async function plan(schoolId: string, classId: string, academicYear: string) {
  const [students, structures] = await Promise.all([
    Student.find({ schoolId, classId, status: "active" }).select("_id firstName lastName admissionNo").lean(),
    FeeStructure.find({ schoolId, classId, academicYear, status: "active" }).populate("feeHeadId", "name code").lean(),
  ]);
  if (!students.length || !structures.length) throw AppError.badRequest("No active students or active fee structures found");

  const feeIds = await Fee.find({ schoolId, studentId: { $in: students.map(s => s._id) }, academicYear })
    .select("_id studentId feeStructureId paidAmount totalDue balance")
    .lean();
  const existing = new Map(feeIds.map(f => [`${f.studentId}:${f.feeStructureId}`, f]));
  const itemIds = await FeeItem.find({ schoolId, studentId: { $in: students.map(s => s._id) }, academicYear })
    .select("studentId feeId feeHeadId")
    .lean();
  const itemizedFees = new Set(itemIds.map(i => i.feeId.toString()));

  const operations: any[] = [];
  let unmapped = 0;
  let paidAggregateBlocked = 0;
  for (const student of students) {
    for (const structure of structures) {
      const key = `${student._id}:${structure._id}`;
      const concession = calculateConcession(structure.amount, structure);
      const feeHead = structure.feeHeadId as any;
      if (!feeHead?._id) unmapped++;
      const known = existing.get(key);
      const feeExists = existing.has(key);
      const paidAggregateBlockedForItemization = Boolean(known && !itemizedFees.has(known._id.toString()) && (known.paidAmount ?? 0) > 0);
      if (paidAggregateBlockedForItemization && feeHead?._id) paidAggregateBlocked++;
      operations.push({
        student,
        structure,
        concession,
        feeExists,
        feeHead,
        itemExists: known ? itemizedFees.has(known._id.toString()) : false,
        paidAggregateBlockedForItemization,
      });
    }
  }

  return {
    students,
    structures,
    operations,
    unmapped,
    paidAggregateBlocked,
    newFees: operations.filter(x => !x.feeExists).length,
    newItems: operations.filter(x => x.feeHead && !x.itemExists && !x.paidAggregateBlockedForItemization).length,
  };
}

export async function previewItemizedFeeGeneration(req: Request, res: Response, next: NextFunction) {
  try {
    const { schoolId } = context(req);
    const { classId, academicYear } = body(req);
    const p = await plan(schoolId, classId, academicYear);
    res.json({
      preview: {
        classId,
        academicYear,
        students: p.students.length,
        structures: p.structures.length,
        prospectiveFees: p.newFees,
        prospectiveItems: p.newItems,
        unmappedStructures: p.unmapped,
        paidAggregateBlocked: p.paidAggregateBlocked,
        warnings: [
          ...(p.unmapped ? ["Some active fee structures have no fee head mapping; those structures will not create itemized FeeItems."] : []),
          ...(p.paidAggregateBlocked ? ["Some existing aggregate fees already have payments; those fees are blocked from itemization to prevent incorrect zero-paid FeeItems."] : []),
        ],
      },
    });
  } catch (e) {
    next(e);
  }
}

export async function generateItemizedFees(req: Request, res: Response, next: NextFunction) {
  try {
    const { schoolId, userId } = context(req);
    const { classId, academicYear } = body(req);
    const p = await plan(schoolId, classId, academicYear);
    let feesCreated = 0;
    let itemsCreated = 0;
    let paidAggregateBlocked = 0;

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        feesCreated = itemsCreated = paidAggregateBlocked = 0;
        for (const op of p.operations) {
          let fee = await Fee.findOne({ schoolId, studentId: op.student._id, feeStructureId: op.structure._id, academicYear }).session(session);
          if (!fee) {
            const { discount, totalDue } = op.concession;
            [fee] = await Fee.create([{
              schoolId,
              studentId: op.student._id,
              feeStructureId: op.structure._id,
              amount: op.structure.amount,
              discount,
              fine: 0,
              totalDue,
              paidAmount: 0,
              balance: totalDue,
              status: totalDue === 0 ? FeeStatus.WAIVED : FeeStatus.PENDING,
              academicYear,
            }], { session });
            feesCreated++;
          }
          if (!fee) throw AppError.notFound("Fee could not be created");

          if (op.feeHead && !await FeeItem.exists({ schoolId, feeId: fee._id }).session(session)) {
            if ((fee.paidAmount ?? 0) > 0) {
              paidAggregateBlocked++;
              continue;
            }
            fee.stateRevision = (fee.stateRevision ?? 0) + 1;
            await fee.save({ session });
            await FeeItem.create([{
              schoolId,
              studentId: op.student._id,
              feeId: fee._id,
              feeHeadId: op.feeHead._id,
              academicYear,
              label: op.feeHead.name,
              amount: fee.amount,
              discount: fee.discount,
              fine: fee.fine,
              totalDue: fee.totalDue,
              paidAmount: 0,
              balance: fee.totalDue,
              status: fee.totalDue === 0 ? "waived" : "pending",
              dueDate: op.structure.dueDate,
              adjustments: [],
            }], { session });
            itemsCreated++;
          }
        }
        await createAuditLog({
          userId, session,
          schoolId,
          action: "GENERATE_ITEMIZED_FEES",
          entity: "Fee",
          entityId: classId,
          after: { classId, academicYear, feesCreated, itemsCreated, paidAggregateBlocked, unmappedStructures: p.unmapped },
        });
      });
    } finally { await session.endSession(); }
    res.json({ generated: { fees: feesCreated, items: itemsCreated }, paidAggregateBlocked, unmappedStructures: p.unmapped });
  } catch (e) {
    next(e);
  }
}
