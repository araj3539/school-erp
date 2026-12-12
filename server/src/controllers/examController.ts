import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";
import { Exam, ExamResult, AcademicYear, Class, Subject, Student, Teacher, School, ResultTemplate } from "../models/index.js";
import { AppError } from "../utils/errors.js";
import { getTenantId } from "../utils/tenant.js";
import { createAuditLog } from "../services/auditLog.js";
import { enqueueResultPublicationNotification } from "../services/notificationService.js";
import { UserRole } from "@school-erp/shared";
function examFilter(req: Request, extra: Record<string, unknown> = {}) {
  return { schoolId: getTenantId(req), ...extra } as Record<string, any>;
}
async function assertTeacherCanMark(req: Request, exam: any, subjectIds: string[]) {
  if (req.user!.role !== UserRole.TEACHER) return;
  const teacher = await Teacher.findOne({
    userId: req.user!.userId,
    schoolId: getTenantId(req),
    status: "active",
  })
    .select("subjects classTeacherOf")
    .lean();
  if (!teacher) throw AppError.forbidden("Teacher profile not found");
  const classAllowed = teacher.classTeacherOf?.some((id: any) => id.toString() === exam.classId.toString());
  const subjectsAllowed = subjectIds.every((id) => teacher.subjects?.some((s: any) => s.toString() === id));
  if (!classAllowed && !subjectsAllowed)
    throw AppError.forbidden("You are not assigned to this exam class or subject");
}
function calculate(exam: any, marks: Array<{ subjectId: string; value: number; absent?: boolean }>) {
  const bySubject = new Map(exam.subjects.map((s: any) => [s.subjectId.toString(), s]));
  if (marks.length !== exam.subjects.length)
    throw AppError.badRequest("Marks must be supplied for every exam subject");
  const seen = new Set<string>();
  let total = 0,
    obtained = 0,
    passed = true;
  for (const mark of marks) {
    if (seen.has(mark.subjectId)) throw AppError.badRequest("Duplicate subject marks");
    seen.add(mark.subjectId);
    const config: any = bySubject.get(mark.subjectId);
    if (!config) throw AppError.badRequest("Subject is not part of this exam");
    if (mark.value > config.maxMarks)
      throw AppError.badRequest(`Marks cannot exceed ${config.maxMarks} for this subject`);
    if (mark.absent && mark.value !== 0) throw AppError.badRequest("Absent marks must be zero");
    total += config.maxMarks;
    obtained += mark.value;
    if (mark.absent || mark.value < config.passMarks) passed = false;
  }
  const percentage = total ? Math.round((obtained / total) * 10000) / 100 : 0;
  const rule = [...exam.gradeRules]
    .sort((a: any, b: any) => b.minPercentage - a.minPercentage)
    .find((r: any) => percentage >= r.minPercentage && percentage <= r.maxPercentage);
  if (!rule) throw AppError.badRequest("No grade rule matches the calculated percentage");
  return {
    totalMarks: total,
    obtainedMarks: obtained,
    percentage,
    grade: rule.grade,
    result: passed ? "pass" : "fail",
  };
}
export async function getExams(req: Request, res: Response, next: NextFunction) {
  try {
    const q: any = req.validatedQuery || {};
    const filter: any = examFilter(req);
    if (q.academicYearId) filter.academicYearId = q.academicYearId;
    if (q.classId) filter.classId = q.classId;
    if (q.status) filter.status = q.status;
    if (req.user!.role === UserRole.STUDENT || req.user!.role === UserRole.PARENT)
      filter.status = "published";
    const skip = (q.page - 1) * q.limit;
    const [data, total] = await Promise.all([
      Exam.find(filter)
        .populate("academicYearId classId subjects.subjectId")
        .sort({ startDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(q.limit)
        .lean(),
      Exam.countDocuments(filter),
    ]);
    res.json({
      data,
      pagination: { page: q.page, limit: q.limit, total, totalPages: Math.ceil(total / q.limit) },
    });
  } catch (e) {
    next(e);
  }
}
export async function getExamById(req: Request, res: Response, next: NextFunction) {
  try {
    const p: any = req.validatedParams || {};
    const exam = await Exam.findOne(examFilter(req, { _id: p.id })).populate(
      "academicYearId classId subjects.subjectId",
    );
    if (!exam) throw AppError.notFound("Exam not found");
    if (
      (req.user!.role === UserRole.STUDENT || req.user!.role === UserRole.PARENT) &&
      exam.status !== "published"
    )
      throw AppError.notFound("Exam not found");
    res.json({ exam });
  } catch (e) {
    next(e);
  }
}
export async function createExam(req: Request, res: Response, next: NextFunction) {
  try {
    const d: any = req.validatedBody;
    const schoolId = getTenantId(req);
    const [year, klass] = await Promise.all([
      AcademicYear.findOne({ _id: d.academicYearId, schoolId }),
      Class.findOne({ _id: d.classId, schoolId }),
    ]);
    if (!year || !klass) throw AppError.badRequest("Academic year and class must belong to this school");
    const ids = d.subjects.map((s: any) => s.subjectId);
    const subjects = await Subject.find({ _id: { $in: ids }, schoolId, classIds: d.classId })
      .select("_id")
      .lean();
    if (subjects.length !== ids.length)
      throw AppError.badRequest("Every exam subject must belong to this school and class");
    const existing = await Exam.findOne({
      schoolId,
      academicYearId: d.academicYearId,
      classId: d.classId,
      name: d.name,
    });
    if (existing)
      throw AppError.conflict("An exam with this name already exists for this class and academic year");
    const exam = await Exam.create({ ...d, schoolId, status: "draft" });
    await createAuditLog({
      schoolId,
      userId: req.user!.userId,
      action: "CREATE",
      entity: "Exam",
      entityId: exam._id.toString(),
      after: {
        name: exam.name,
        classId: exam.classId.toString(),
        academicYearId: exam.academicYearId.toString(),
      },
    });
    res.status(201).json({ exam });
  } catch (e) {
    next(e);
  }
}
export async function updateExam(req: Request, res: Response, next: NextFunction) {
  try {
    const p: any = req.validatedParams || {};
    const exam = await Exam.findOne(examFilter(req, { _id: p.id }));
    if (!exam) throw AppError.notFound("Exam not found");
    if (exam.status === "published")
      throw AppError.conflict("Published exams cannot be edited; use the audited result correction workflow");
    const d: any = req.validatedBody;
    const schoolId = getTenantId(req);
    if (d.academicYearId || d.classId) {
      const [year, klass] = await Promise.all([
        AcademicYear.findOne({ _id: d.academicYearId ?? exam.academicYearId, schoolId }),
        Class.findOne({ _id: d.classId ?? exam.classId, schoolId }),
      ]);
      if (!year || !klass) throw AppError.badRequest("Academic year and class must belong to this school");
    }
    if (d.subjects || d.classId) {
      const ids = (d.subjects ?? exam.subjects).map((s: any) => s.subjectId);
      const subjects = await Subject.find({
        _id: { $in: ids },
        schoolId,
        classIds: d.classId ?? exam.classId,
      })
        .select("_id")
        .lean();
      if (subjects.length !== ids.length)
        throw AppError.badRequest("Every exam subject must belong to this school and class");
    }
    if (d.subjects || d.gradeRules || d.classId || d.academicYearId) {
      const enteredResults = await ExamResult.countDocuments({ schoolId, examId: exam._id });
      if (enteredResults > 0)
        throw AppError.conflict(
          "Exam already has entered results; subjects, grade rules, class, or academic year cannot be changed",
        );
    }
    Object.assign(exam, d);
    await exam.save();
    await createAuditLog({
      schoolId,
      userId: req.user!.userId,
      action: "UPDATE",
      entity: "Exam",
      entityId: p.id,
      after: d,
    });
    res.json({ exam });
  } catch (e) {
    next(e);
  }
}
async function publishResults(req: Request, examId: string, templateId?: string, bulk = false) {
  const schoolId = getTenantId(req);
  const publishedBy = new mongoose.Types.ObjectId(req.user!.userId);
  const publication = await mongoose.connection.transaction(async (session) => {
    const exam = await Exam.findOne({ _id: examId, schoolId }).session(session);
    if (!exam) throw AppError.notFound("Exam not found");
    const alreadyPublished = exam.status === "published";
    const resultFilter = { schoolId, examId: exam._id };
    const resultCount = await ExamResult.countDocuments(resultFilter).session(session);
    if (!resultCount && !alreadyPublished) {
      if (bulk) return { exam, skipped: true, alreadyPublished };
      throw AppError.badRequest("Enter at least one student result before publishing");
    }
    if (!alreadyPublished) {
      exam.status = "published";
      exam.publishedAt = new Date();
      exam.publishedBy = publishedBy;
      await exam.save({ session });
    }
    await ExamResult.updateMany(
      { ...resultFilter, status: "draft" },
      {
        status: "published",
        publishedAt: exam.publishedAt ?? new Date(),
        publishedBy: exam.publishedBy ?? publishedBy,
      },
      { session },
    );
    await createAuditLog({
      schoolId,
      userId: req.user!.userId,
      action: alreadyPublished ? "PUBLISH_ALREADY" : bulk ? "BULK_PUBLISH" : "PUBLISH",
      entity: "Exam",
      entityId: examId,
      after: { status: "published", resultCount, templateId },
      session,
    });
    if (!alreadyPublished) {
      await enqueueResultPublicationNotification({ _id: exam._id, schoolId: exam.schoolId, name: exam.name,
        classId: exam.classId, publishedAt: exam.publishedAt! }, session);
    }
    return { exam, skipped: false, alreadyPublished };
  });
  return publication;
}

async function validateTemplate(schoolId: string, templateId?: string) {
  if (templateId && !(await ResultTemplate.exists({ _id: templateId, schoolId, isActive: true }))) {
    throw AppError.notFound("Result template not found or inactive");
  }
}

export async function publishExam(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.validatedParams as { id: string };
    const { templateId } = (req.validatedBody ?? {}) as { templateId?: string };
    await validateTemplate(getTenantId(req), templateId);
    const { exam, alreadyPublished } = await publishResults(req, id, templateId);
    res.json({ exam, ...(alreadyPublished && { message: "Exam is already published" }) });
  } catch (error) {
    next(error);
  }
}

export async function bulkPublishExams(req: Request, res: Response, next: NextFunction) {
  try {
    const { examIds, templateId } = req.validatedBody as { examIds: string[]; templateId?: string };
    const schoolId = getTenantId(req);
    await validateTemplate(schoolId, templateId);
    const count = await Exam.countDocuments({ _id: { $in: examIds }, schoolId, status: "draft" });
    if (count !== examIds.length)
      throw AppError.badRequest(
        "Some exams were not found, already published, or do not belong to this school",
      );
    const results = [];
    for (const examId of examIds) {
      try {
        const { exam, skipped } = await publishResults(req, examId, templateId, true);
        results.push(
          skipped
            ? { examId, status: "skipped", error: "No student results entered" }
            : { examId, status: "published", publishedAt: exam.publishedAt },
        );
      } catch (error) {
        results.push({
          examId,
          status: "error",
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }
    res.json({
      results,
      total: results.length,
      published: results.filter((r) => r.status === "published").length,
    });
  } catch (error) {
    next(error);
  }
}
export async function upsertMarks(req: Request, res: Response, next: NextFunction) {
  try {
    const saved = await mongoose.connection.transaction(async (session) => {
      const p: any = req.validatedParams || {};
      const exam = await Exam.findOne(examFilter(req, { _id: p.id })).session(session);
      if (!exam) throw AppError.notFound("Exam not found");
      if (exam.status === "published")
        throw AppError.conflict("Published exam marks cannot be changed through marks entry");
      const d: any = req.validatedBody;
      const student = await Student.findOne({
        _id: d.studentId,
        schoolId: getTenantId(req),
        classId: exam.classId,
      })
        .session(session)
        .lean();
      if (!student) throw AppError.badRequest("Student must belong to the exam class and school");
      await assertTeacherCanMark(
        req,
        exam,
        d.marks.map((m: any) => m.subjectId),
      ); // Serialize marks entry with exam edits and publication, including a student's first result.
      await Exam.updateOne(
        { _id: exam._id, schoolId: getTenantId(req), status: "draft" },
        { $inc: { __v: 1 } },
        { session },
      );
      const calculated = calculate(exam, d.marks);
      const previous = await ExamResult.findOne({
        schoolId: getTenantId(req),
        examId: exam._id,
        studentId: student._id,
      })
        .session(session)
        .lean();
      const result = await ExamResult.findOneAndUpdate(
        { schoolId: getTenantId(req), examId: exam._id, studentId: student._id },
        {
          schoolId: getTenantId(req),
          examId: exam._id,
          studentId: student._id,
          classId: student.classId,
          sectionId: student.sectionId,
          academicYearId: exam.academicYearId,
          marks: d.marks,
          ...calculated,
          status: "draft",
        },
        { upsert: true, new: true, setDefaultsOnInsert: true, session, runValidators: true },
      );
      await createAuditLog({
        schoolId: getTenantId(req),
        session,
        userId: req.user!.userId,
        action: previous ? "UPDATE" : "CREATE",
        entity: "ExamResult",
        entityId: result._id.toString(),
        before: previous
          ? { marks: previous.marks, percentage: previous.percentage, grade: previous.grade }
          : undefined,
        after: { marks: result.marks, percentage: result.percentage, grade: result.grade },
      });
      return result;
    });
    res.json({ result: saved });
  } catch (e) {
    next(e);
  }
}
export async function correctResult(req: Request, res: Response, next: NextFunction) {
  try {
    const saved = await mongoose.connection.transaction(async (session) => {
      const p: any = req.validatedParams || {},
        d: any = req.validatedBody;
      if (req.user!.role !== UserRole.PRINCIPAL && req.user!.role !== UserRole.SUPER_ADMIN)
        throw AppError.forbidden("Only school management can correct results");
      const exam = await Exam.findOne(examFilter(req, { _id: p.id })).session(session);
      if (!exam) throw AppError.notFound("Exam not found");
      if (exam.status !== "published")
        throw AppError.badRequest("Corrections are available only after publishing");
      const result = await ExamResult.findOne(
        examFilter(req, { examId: exam._id, studentId: d.studentId }),
      ).session(session);
      if (!result) throw AppError.notFound("Student result not found");
      const config = exam.subjects.find((s: any) => s.subjectId.toString() === d.subjectId);
      if (!config) throw AppError.badRequest("Subject is not part of this exam");
      if (d.value > config.maxMarks) throw AppError.badRequest("Marks exceed subject maximum");
      if (d.absent && d.value !== 0) throw AppError.badRequest("Absent marks must be zero");
      if (!result.marks.some((m: any) => m.subjectId.toString() === d.subjectId))
        throw AppError.badRequest("No marks recorded for this subject");
      const before = {
        marks: result.marks,
        obtainedMarks: result.obtainedMarks,
        percentage: result.percentage,
        grade: result.grade,
        result: result.result,
      };
      const marks = result.marks.map((m) => ({
        subjectId: m.subjectId.toString(),
        value: m.subjectId.toString() === d.subjectId ? d.value : m.value,
        absent: m.subjectId.toString() === d.subjectId ? d.absent : m.absent,
      }));
      Object.assign(result, calculate(exam, marks));
      result.set("marks", marks);
      result.status = "published";
      await result.save({ session });
      await createAuditLog({
        schoolId: getTenantId(req),
        session,
        userId: req.user!.userId,
        action: "CORRECT",
        entity: "ExamResult",
        entityId: result._id.toString(),
        before: { ...before, reason: d.reason },
        after: {
          marks: result.marks,
          obtainedMarks: result.obtainedMarks,
          percentage: result.percentage,
          grade: result.grade,
          result: result.result,
          reason: d.reason,
        },
      });
      return result;
    });
    res.json({ result: saved });
  } catch (e) {
    next(e);
  }
}
export async function getResults(req: Request, res: Response, next: NextFunction) {
  try {
    const q: any = req.validatedQuery || {};
    const schoolId = getTenantId(req);
    const filter: any = examFilter(req);
    if (q.examId) filter.examId = q.examId;
    if (q.studentId) filter.studentId = q.studentId;
    if (q.classId) filter.classId = q.classId;
    if (q.status) filter.status = q.status;
    if (req.user!.role === UserRole.STUDENT || req.user!.role === UserRole.PARENT) filter.status = "published";
    if (req.user!.role === UserRole.STUDENT) {
      const student = await Student.findOne({ schoolId, userId: req.user!.userId }).select("_id").lean();
      filter.studentId = student ? student._id : { $in: [] };
    }
    if (req.user!.role === UserRole.PARENT) {
      const children = await Student.find({ schoolId, parentIds: req.user!.userId }).select("_id").lean();
      filter.studentId = { $in: children.map((c) => c._id) };
    }
    if (req.user!.role === UserRole.TEACHER) {
      const teacher = await Teacher.findOne({ userId: req.user!.userId, schoolId, status: "active" }).select("classTeacherOf").lean();
      const classIds = teacher?.classTeacherOf ?? [];
      if (!classIds.length) {
        res.json({ data: [], pagination: { page: q.page, limit: q.limit, total: 0, totalPages: 0 } });
        return;
      }
      if (q.classId && !classIds.some((id: any) => id.toString() === String(q.classId))) {
        throw AppError.forbidden("You are not assigned to this class");
      }
      if (!q.classId) filter.classId = { $in: classIds };
    }
    const skip = (q.page - 1) * q.limit;
    const [data, total] = await Promise.all([
      ExamResult.find(filter).populate("examId studentId classId sectionId marks.subjectId").sort({ createdAt: -1 }).skip(skip).limit(q.limit).lean(),
      ExamResult.countDocuments(filter),
    ]);
    res.json({ data, pagination: { page: q.page, limit: q.limit, total, totalPages: Math.ceil(total / q.limit) } });
  } catch (e) { next(e); }
}
export async function getResultById(req: Request, res: Response, next: NextFunction) {
  try {
    const p: any = req.validatedParams || {};
    const schoolId = getTenantId(req);
    const result: any = await ExamResult.findOne(
      examFilter(req, { _id: p.id, ...([UserRole.PARENT, UserRole.STUDENT].some((role) => role === req.user!.role) ? { status: "published" } : {}) }),
    ).populate("examId studentId classId sectionId marks.subjectId").lean();
    if (!result) throw AppError.notFound("Result not found");
    if (req.user!.role === UserRole.STUDENT) {
      const student = await Student.findOne({ _id: result.studentId?._id || result.studentId, schoolId, userId: req.user!.userId }).select("_id").lean();
      if (!student) throw AppError.forbidden("You can only view your own result");
    }
    if (req.user!.role === UserRole.PARENT) {
      const student = await Student.findOne({ _id: result.studentId?._id || result.studentId, schoolId, parentIds: req.user!.userId }).select("_id").lean();
      if (!student) throw AppError.forbidden("You can only view your child's result");
    }
    if (req.user!.role === UserRole.TEACHER) {
      const exam = result.examId;
      const subjectIds = (result.marks ?? []).map((m: any) => (m.subjectId?._id || m.subjectId)?.toString()).filter(Boolean);
      await assertTeacherCanMark(req, { classId: result.classId?._id || result.classId, ...(exam ? { classId: exam.classId || result.classId?._id || result.classId } : {}) }, subjectIds);
    }
    res.json({ result });
  } catch (e) { next(e); }
}
export async function downloadReportCard(req:Request,res:Response,next:NextFunction){try{const p:any=req.validatedParams||{};const result:any=await ExamResult.findOne(examFilter(req,{_id:p.id,status:"published"})).populate("examId studentId classId sectionId marks.subjectId").lean();if(!result)throw AppError.notFound("Published result not found");const studentId=result.studentId?._id||result.studentId;if(req.user!.role===UserRole.STUDENT){const own=await Student.findOne({_id:studentId,schoolId:getTenantId(req),userId:req.user!.userId}).select("_id").lean();if(!own)throw AppError.forbidden("You can only download your own report card");}if(req.user!.role===UserRole.PARENT){const child=await Student.findOne({_id:studentId,schoolId:getTenantId(req),parentIds:req.user!.userId}).select("_id").lean();if(!child)throw AppError.forbidden("You can only download your child's report card");}const school=await School.findById(getTenantId(req)).select("name address phone email").lean();const PDFDocument=(await import("pdfkit")).default;const doc=new PDFDocument({margin:48});const chunks:Buffer[]=[];doc.on("data",(chunk:Buffer)=>chunks.push(chunk));doc.on("end",()=>{const safeName=String(result.studentId?.firstName||"student").replace(/[^a-zA-Z0-9_-]+/g,"-");res.setHeader("Content-Type","application/pdf");res.setHeader("Content-Disposition",`attachment; filename="report-card-${safeName}.pdf"`);res.send(Buffer.concat(chunks));});doc.fontSize(18).text(school?.name||"School ERP",{align:"center"});doc.fontSize(10).text(school?.address||"",{align:"center"});doc.text([school?.phone,school?.email].filter(Boolean).join(" | "),{align:"center"});doc.moveDown();doc.fontSize(16).text("Academic Report Card",{align:"center"});doc.moveDown();doc.fontSize(11).text(`Exam: ${result.examId?.name||"-"}`);doc.text(`Student: ${result.studentId?.firstName||""} ${result.studentId?.lastName||""}`);doc.text(`Admission No: ${result.studentId?.admissionNo||"-"}`);doc.text(`Class: ${result.classId?.displayName||"-"}${result.sectionId?.name?` - ${result.sectionId.name}`:""}`);doc.moveDown();doc.font("Helvetica-Bold").text("Subject | Marks | Maximum");doc.font("Helvetica");for(const mark of result.marks||[])doc.text(`${mark.subjectId?.name||"Subject"} | ${mark.absent?"Absent":mark.value} | ${result.examId?.subjects?.find((s:any)=>(s.subjectId?._id||s.subjectId)?.toString()===mark.subjectId?._id?.toString())?.maxMarks??"-"}`);doc.moveDown();doc.font("Helvetica-Bold").text(`Total: ${result.obtainedMarks} / ${result.totalMarks}`);doc.text(`Percentage: ${result.percentage}%`);doc.text(`Grade: ${result.grade}`);doc.text(`Result: ${String(result.result).toUpperCase()}`);doc.end();}catch(e){next(e);}}
