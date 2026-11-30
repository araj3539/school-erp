import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";
import { Attendance, Student, Class, Section, Teacher, AcademicYear, School } from "../models/index.js";
import { createAuditLog } from "../services/auditLog.js";
import { enqueueAttendanceNotifications } from "../services/notificationService.js";
import { AppError } from "../utils/errors.js";
import { parseCalendarDate, addCalendarDays } from "../utils/calendarDate.js";
import { getTenantId } from "../utils/tenant.js";
import { BulkAttendanceSchema, UserRole } from "@school-erp/shared";
import { Types } from "mongoose";
import { generateExcelFile, parseExcelFile } from "../services/excel.js";

interface MulterRequest extends Request { file?: Express.Multer.File; }

async function assertTeacherClassAccess(req: Request, classId: string) {
  if (req.user!.role !== UserRole.TEACHER) return;
  const teacher = await Teacher.findOne({ userId: req.user!.userId, schoolId: getTenantId(req) }).select("classTeacherOf").lean();
  if (!teacher || !teacher.classTeacherOf.some((id) => id.toString() === classId)) throw AppError.forbidden("You are not assigned to this class");
}
async function getTeacherClassIds(req: Request) {
  if (req.user!.role !== UserRole.TEACHER) return null;
  const teacher = await Teacher.findOne({ userId: req.user!.userId, schoolId: getTenantId(req) }).select("classTeacherOf").lean();
  return teacher?.classTeacherOf ?? [];
}
async function assertStudentOwnAccess(req: Request, studentId: string) {
  if (req.user!.role !== UserRole.STUDENT) return;
  const student = await Student.findOne({ _id: studentId, schoolId: getTenantId(req), userId: req.user!.userId }).select("_id").lean();
  if (!student) throw AppError.forbidden("Students can only access their own attendance");
}
async function assertParentChildAccess(req: Request, studentId: string) {
  if (req.user!.role !== UserRole.PARENT) return;
  const student = await Student.findOne({ _id: studentId, schoolId: getTenantId(req), parentIds: req.user!.userId }).select("_id").lean();
  if (!student) throw AppError.forbidden("Parents can only access attendance for their linked children");
}
function calendarDayStart(value: Date): Date {
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
}
async function assertAttendanceDateInCurrentAcademicYear(schoolId: Types.ObjectId, date: Date) {
  const school = await School.findById(schoolId).select("academicYear").lean();
  if (!school?.academicYear) throw AppError.conflict("School does not have a current academic year configured");
  const academicYear = await AcademicYear.findOne({ _id: school.academicYear, schoolId }).select("startDate endDate").lean();
  if (!academicYear) throw AppError.conflict("Current academic year could not be resolved");
  const startDay = calendarDayStart(academicYear.startDate);
  const endDay = calendarDayStart(academicYear.endDate);
  if (date < startDay || date > endDay) throw AppError.badRequest("Attendance date must fall within the current academic year");
}
function assertAttendanceCorrectionAccess(req: Request, lifecycle: string) {
  if (req.user!.role !== UserRole.PRINCIPAL && req.user!.role !== UserRole.SUPER_ADMIN) throw AppError.forbidden("Only school management can correct existing attendance");
  if (lifecycle === "LOCKED" || lifecycle === "CORRECTION_REQUESTED") throw AppError.conflict("Use the approved correction workflow for locked attendance");
}
// Attendance statuses are snake_case enum values (half_day/on_leave) while the
// API summary contracts use camelCase keys — map explicitly so every status is
// counted under the right key.
function attendanceSummaryKey(status: string): "present" | "absent" | "late" | "halfDay" | "onLeave" | null {
  switch (status) {
    case "present": case "absent": case "late": return status;
    case "half_day": return "halfDay";
    case "on_leave": return "onLeave";
    default: return null;
  }
}
async function validateAttendanceEntry(req: Request, entry: any, session: mongoose.ClientSession) {
  const schoolId = getTenantId(req);
  const date = parseCalendarDate(String(entry.date));
  await assertAttendanceDateInCurrentAcademicYear(new Types.ObjectId(schoolId), date);
  await assertTeacherClassAccess(req, entry.classId);
  const cls = await Class.findOne({ _id: entry.classId, schoolId }).select("_id").session(session);
  const section = await Section.findOne({ _id: entry.sectionId, classId: entry.classId, schoolId }).select("_id").session(session);
  if (!cls || !section) throw AppError.notFound("Class or section not found");
  const studentIds = entry.records.map((record: any) => record.studentId);
  if (new Set(studentIds).size !== studentIds.length) throw AppError.badRequest("Attendance records must contain each student only once");
  const studentCount = await Student.countDocuments({ _id: { $in: studentIds }, classId: entry.classId, sectionId: entry.sectionId, schoolId, status: "active" }).session(session);
  if (studentCount !== studentIds.length) throw AppError.badRequest("Attendance records must only contain active students in this class and section");
  return { schoolId, date, records: entry.records.map((record: any) => ({ ...record, studentId: new Types.ObjectId(record.studentId) })) };
}

export async function getAttendance(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as any;
    const { page = 1, limit = 20, sortBy, sortOrder, ...filters } = query;
    const dbQuery: any = { schoolId: getTenantId(req) };
    const teacherClassIds = await getTeacherClassIds(req);
    if (teacherClassIds) {
      if (teacherClassIds.length === 0) return res.json({ data: [], pagination: { page, limit, total: 0, totalPages: 0 } });
      if (filters.classId) await assertTeacherClassAccess(req, filters.classId);
      else dbQuery.classId = { $in: teacherClassIds };
    }
    if (filters.classId) dbQuery.classId = filters.classId;
    if (filters.sectionId) dbQuery.sectionId = filters.sectionId;
    if (filters.date) { const date = parseCalendarDate(String(filters.date)); dbQuery.date = { $gte: date, $lt: addCalendarDays(date, 1) }; }
    if (filters.startDate || filters.endDate) { dbQuery.date = {}; if (filters.startDate) dbQuery.date.$gte = parseCalendarDate(String(filters.startDate)); if (filters.endDate) dbQuery.date.$lt = addCalendarDays(parseCalendarDate(String(filters.endDate)), 1); }
    const sort: any = {}; if (sortBy) sort[sortBy] = sortOrder === "asc" ? 1 : -1; else sort.date = -1;
    const skip = (page - 1) * limit;
    const [attendance, total] = await Promise.all([Attendance.find(dbQuery).populate("classId sectionId markedBy").sort(sort).skip(skip).limit(limit).lean(), Attendance.countDocuments(dbQuery)]);
    res.json({ data: attendance, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
}

async function writeRegister(req: Request, entry: any, session: mongoose.ClientSession, source = "direct-re-mark") {
  const { schoolId, date, records } = await validateAttendanceEntry(req, entry, session);
  const key = { schoolId, date, classId: entry.classId, sectionId: entry.sectionId };
  const actor = new Types.ObjectId(req.user!.userId);
  let attendance = await Attendance.findOne(key).session(session);
  const corrected = Boolean(attendance);
  const before = attendance?.toObject().records;
  if (attendance) {
    assertAttendanceCorrectionAccess(req, attendance.lifecycle);
    attendance.records = records;
    attendance.markedBy = actor;
    attendance.lifecycle = "CORRECTED";
    const now = new Date();
    attendance.corrections.push({ requestedBy: actor, requestedAt: now, reason: source, correctedBy: actor, correctedAt: now });
    await attendance.save({ session });
  } else {
    [attendance] = await Attendance.create([{ ...key, markedBy: actor, records }], { session });
  }
  await createAuditLog({
    schoolId, userId: req.user!.userId, action: corrected ? "CORRECT" : "CREATE",
    entity: "Attendance", entityId: attendance._id.toString(), session,
    before: before ? { records: before } : undefined,
    after: { ...key, recordsCount: records.length, records: attendance.records, lifecycle: attendance.lifecycle, source },
  });
  await enqueueAttendanceNotifications(attendance, session);
  return { attendance, corrected };
}

export async function markAttendance(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await mongoose.connection.transaction(session => writeRegister(req, req.validatedBody, session));
    res.status(result.corrected ? 200 : 201).json(result);
  } catch (error) { next(error); }
}

export async function bulkMarkAttendance(req: Request, res: Response, next: NextFunction) {
  try {
    const { entries } = req.validatedBody as any;
    const writes = await mongoose.connection.transaction(async session => {
      const results = [];
      for (const entry of entries) results.push(await writeRegister(req, entry, session));
      return results;
    });
    const results = writes.map(({ corrected }, index) => {
      const { date, classId, sectionId } = entries[index];
      return { date, classId, sectionId, corrected };
    });
    res.json({ results, count: results.length });
  } catch (error) { next(error); }
}

export async function importAttendanceSpreadsheet(req: MulterRequest, res: Response, next: NextFunction) {
  const session = await mongoose.startSession();
  try {
    if (!req.file) throw AppError.badRequest("No file uploaded", "FILE_REQUIRED");
    const schoolId = getTenantId(req);
    const rows = await parseExcelFile(req.file.buffer);
    if (!rows.length) throw AppError.badRequest("Excel file contains no data rows", "EMPTY_IMPORT");

    const validationErrors: { row: number; message: string }[] = [];
    const grouped = new Map<string, any>();
    const admissionKeys = new Set<string>();
    for (const [index, row] of rows.entries()) {
      const rowNumber = index + 2;
      const date = String(row.date ?? "").trim();
      const classId = String(row.classId ?? "").trim();
      const sectionId = String(row.sectionId ?? "").trim();
      const admissionNo = String(row.admissionNo ?? "").trim();
      const status = String(row.status ?? "").trim();
      const remark = String(row.remark ?? "").trim();
      if (!date || !classId || !sectionId || !admissionNo || !status) {
        validationErrors.push({ row: rowNumber, message: "Required columns: date, classId, sectionId, admissionNo, status" });
        continue;
      }
      const key = `${date}|${classId}|${sectionId}`;
      const studentKey = `${key}|${admissionNo.toLowerCase()}`;
      if (admissionKeys.has(studentKey)) {
        validationErrors.push({ row: rowNumber, message: `Duplicate attendance row for admissionNo ${admissionNo}` });
        continue;
      }
      admissionKeys.add(studentKey);
      if (!grouped.has(key)) grouped.set(key, { date, classId, sectionId, records: [], rows: [] });
      grouped.get(key).records.push({ admissionNo, status, remark });
      grouped.get(key).rows.push(rowNumber);
    }

    if (grouped.size > 31) validationErrors.push({ row: 1, message: "Attendance import cannot contain more than 31 class/section/date entries" });
    const prepared: any[] = [];
    const preparedRows: number[][] = [];
    for (const entry of grouped.values()) {
      try {
        if (!Types.ObjectId.isValid(entry.classId) || !Types.ObjectId.isValid(entry.sectionId)) throw AppError.badRequest("Invalid classId or sectionId");
        const classId = new Types.ObjectId(entry.classId);
        const sectionId = new Types.ObjectId(entry.sectionId);
        const date = parseCalendarDate(entry.date);
        await assertAttendanceDateInCurrentAcademicYear(new Types.ObjectId(schoolId), date);
        await assertTeacherClassAccess(req, entry.classId);
        const [cls, section] = await Promise.all([
          Class.findOne({ _id: classId, schoolId }).select("_id").session(session),
          Section.findOne({ _id: sectionId, classId, schoolId }).select("_id").session(session),
        ]);
        if (!cls || !section) throw AppError.notFound("Class or section not found");
        const admissionNumbers = entry.records.map((record: any) => record.admissionNo);
        const students = await Student.find({ schoolId, classId, sectionId, status: "active", admissionNo: { $in: admissionNumbers } }).select("_id admissionNo").session(session).lean();
        const studentMap = new Map(students.map((student) => [student.admissionNo.toLowerCase(), student._id]));
        for (const record of entry.records) {
          const studentId = studentMap.get(record.admissionNo.toLowerCase());
          if (!studentId) throw AppError.badRequest(`Active student not found for admissionNo ${record.admissionNo}`);
          record.studentId = studentId.toString();
          delete record.admissionNo;
        }
        prepared.push({ date: entry.date, classId: entry.classId, sectionId: entry.sectionId, records: entry.records });
        preparedRows.push(entry.rows);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Invalid attendance entry";
        entry.rows.forEach((row: number) => validationErrors.push({ row, message }));
      }
    }

    const schemaResult = BulkAttendanceSchema.safeParse({ entries: prepared });
    if (!schemaResult.success) {
      for (const issue of schemaResult.error.issues) {
        const preparedIndex = Number(issue.path[1]);
        const originalRows = Number.isFinite(preparedIndex) && preparedIndex >= 0 && preparedIndex < preparedRows.length ? preparedRows[preparedIndex] : [1];
        for (const row of originalRows) validationErrors.push({ row, message: issue.message });
      }
    }
    if (validationErrors.length) return res.status(400).json({ error: "Attendance import validation failed", code: "VALIDATION_ERROR", errors: validationErrors });

    await session.withTransaction(async () => {
      for (const entry of prepared) await writeRegister(req, entry, session, "spreadsheet-import-re-mark");
    });
    return res.status(200).json({ imported: prepared.length, errors: [] });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
}

export async function exportAttendanceSpreadsheet(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.validatedQuery as any;
    const schoolId = getTenantId(req);
    if (!query.classId || !query.sectionId || !query.date) throw AppError.badRequest("classId, sectionId and date are required for attendance export");
    await assertTeacherClassAccess(req, query.classId);
    const date = parseCalendarDate(String(query.date));
    await assertAttendanceDateInCurrentAcademicYear(new Types.ObjectId(schoolId), date);
    const section = await Section.findOne({ _id: query.sectionId, classId: query.classId, schoolId }).select("_id").lean();
    if (!section) throw AppError.notFound("Class or section not found");
    const students = await Student.find({ schoolId, classId: query.classId, sectionId: query.sectionId, status: "active" }).select("admissionNo firstName lastName").sort({ admissionNo: 1 }).lean();
    const attendance = await Attendance.findOne({ schoolId, classId: query.classId, sectionId: query.sectionId, date }).lean();
    const recordMap = new Map((attendance?.records ?? []).map((record: any) => [record.studentId.toString(), record]));
    const data = students.map((student) => {
      const record = recordMap.get(student._id.toString());
      return { date: String(query.date), classId: query.classId, sectionId: query.sectionId, admissionNo: student.admissionNo, studentName: `${student.firstName} ${student.lastName}`, status: record?.status ?? null, remark: record?.remark ?? "" };
    });
    const workbook = await generateExcelFile(data.length ? data : [{ date: String(query.date), classId: query.classId, sectionId: query.sectionId, admissionNo: "", studentName: "", status: null, remark: "" }], "Attendance");
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename=attendance-${query.date}.xlsx`);
    res.send(workbook);
  } catch (error) { next(error); }
}

export async function getStudentAttendance(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.validatedParams as any;
    const { startDate, endDate } = req.validatedQuery as any;
    const schoolId = getTenantId(req);
    await assertStudentOwnAccess(req, id); await assertParentChildAccess(req, id);
    const student = await Student.findOne({ _id: id, schoolId }).select("_id classId").lean();
    if (!student) throw AppError.notFound("Student not found");
    if (req.user!.role === UserRole.TEACHER && student.classId) await assertTeacherClassAccess(req, student.classId.toString());
    const dbQuery: any = { schoolId, "records.studentId": new Types.ObjectId(id) };
    if (startDate || endDate) { dbQuery.date = {}; if (startDate) dbQuery.date.$gte = parseCalendarDate(String(startDate)); if (endDate) dbQuery.date.$lt = addCalendarDays(parseCalendarDate(String(endDate)), 1); }
    const attendance = await Attendance.find(dbQuery).select({ date: 1, classId: 1, sectionId: 1, schoolId: 1, lifecycle: 1, markedBy: 1, records: { $elemMatch: { studentId: new Types.ObjectId(id) } } }).sort({ date: -1 }).lean();
    const summary = { present: 0, absent: 0, late: 0, halfDay: 0, onLeave: 0 };
    attendance.forEach((a) => { const record = a.records.find((r) => r.studentId.toString() === id); if (!record) return; const key = attendanceSummaryKey(record.status as string); if (key) summary[key]++; });
    res.json({ attendance, summary });
  } catch (error) { next(error); }
}

export async function getMonthlyAttendanceReport(req: Request, res: Response, next: NextFunction) {
  try {
    const { classId, sectionId, month, year } = req.validatedQuery as { classId: string; sectionId: string; month: number; year: number };
    
    const numericMonth = month, numericYear = year;
    if (!Number.isInteger(numericMonth) || numericMonth < 1 || numericMonth > 12 || !Number.isInteger(numericYear) || numericYear < 2000 || numericYear > 2100) throw AppError.badRequest("Invalid month or year");
    await assertTeacherClassAccess(req, classId.toString());
    const startDate = new Date(Date.UTC(numericYear, numericMonth - 1, 1));
    const endDate = new Date(Date.UTC(numericYear, numericMonth, 1));
    const schoolId = getTenantId(req);
    const school = await School.findById(schoolId).select("academicYear").lean();
    if (!school?.academicYear) throw AppError.conflict("School does not have a current academic year configured");
    const academicYear = await AcademicYear.findOne({ _id: school.academicYear, schoolId }).select("startDate endDate name").lean();
    if (!academicYear) throw AppError.conflict("Current academic year could not be resolved");
    const academicStart = calendarDayStart(academicYear.startDate);
    const academicEnd = calendarDayStart(academicYear.endDate);
    if (endDate <= academicStart || startDate > academicEnd) throw AppError.badRequest("Attendance report must fall within the current academic year");
    const section = await Section.findOne({ _id: sectionId, classId, schoolId }).select("_id");
    if (!section) throw AppError.notFound("Class or section not found");
    const students = await Student.find({ classId, sectionId, schoolId, status: "active" }).lean();
    const attendance = await Attendance.find({ classId, sectionId, schoolId, date: { $gte: new Date(Math.max(+startDate, +academicStart)), $lt: new Date(Math.min(+endDate, +addCalendarDays(academicEnd, 1))) } }).sort({ date: 1 }).lean();
    const report = students.map((student: any) => { const studentAttendance = attendance.map((a) => a.records.find((r) => r.studentId.toString() === student._id.toString())?.status ?? null); const counts = { present: 0, absent: 0, late: 0, halfDay: 0, onLeave: 0 }; studentAttendance.forEach((status) => { if (!status) return; const key = attendanceSummaryKey(status as string); if (key) counts[key]++; }); return { studentId: student._id, admissionNo: student.admissionNo, name: `${student.firstName} ${student.lastName}`, attendance: studentAttendance, counts }; });
    res.json({ report, month: numericMonth, year: numericYear, academicYear: academicYear.name });
  } catch (error) { next(error); }
}
