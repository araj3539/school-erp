import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";
import { Class, Section, Subject, Student, Timetable, Homework, Exam } from "../models/index.js";
import { CreateClassSchema, CreateSectionSchema, CreateSubjectSchema, ObjectIdSchema } from "../validators/index.js";
import { createAuditLog } from "../services/auditLog.js";
import { AppError } from "../utils/errors.js";
import { getTenantId, withTenant } from "../utils/tenant.js";

export async function getClasses(req: Request, res: Response, next: NextFunction) {
  try {
    const schoolId = getTenantId(req);
    const query = req.validatedQuery as any;
    const { page = 1, limit = 20, sortBy, sortOrder } = query;
    const sort: any = {};
    if (sortBy) sort[sortBy] = sortOrder === "asc" ? 1 : -1;
    else sort.name = 1;
    const skip = (page - 1) * limit;
    const [classes, total] = await Promise.all([
      Class.find({ schoolId }).populate("classTeacherId sectionIds").sort(sort).skip(skip).limit(limit).lean(),
      Class.countDocuments({ schoolId })
    ]);
    res.json({
      data: classes,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
    });
  } catch (error) {
    next(error);
  }
}

export async function getClassById(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.validatedParams as any;
    const cls = await Class.findOne({ _id: id, schoolId: getTenantId(req) }).populate("classTeacherId sectionIds");
    if (!cls) {
      throw AppError.notFound("Class not found");
    }
    res.json({ class: cls });
  } catch (error) {
    next(error);
  }
}

export async function createClass(req: Request, res: Response, next: NextFunction) {
  try {
    const data = withTenant(req, CreateClassSchema.parse(req.body) as any);
    const existing = await Class.findOne({ schoolId: data.schoolId, name: data.name });
    if (existing) {
      throw AppError.conflict("Class name already exists");
    }
    const cls = await Class.create(data);
    await createAuditLog({
      schoolId: data.schoolId,
      userId: req.user!.userId,
      action: "CREATE",
      entity: "Class",
      entityId: cls._id.toString(),
      after: { name: cls.name, displayName: cls.displayName }
    });
    res.status(201).json({ class: cls });
  } catch (error) {
    next(error);
  }
}

export async function updateClass(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.validatedParams as any;
    const rawData = req.validatedBody as any;
    const { schoolId: _ignored, ...data } = rawData;
    const schoolId = getTenantId(req);
    const cls = await Class.findOneAndUpdate({ _id: id, schoolId }, data, { new: true });
    if (!cls) {
      throw AppError.notFound("Class not found");
    }
    await createAuditLog({
      schoolId,
      userId: req.user!.userId,
      action: "UPDATE",
      entity: "Class",
      entityId: cls._id.toString(),
      after: data
    });
    res.json({ class: cls });
  } catch (error) {
    next(error);
  }
}

export async function deleteClass(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.validatedParams as any;
    const schoolId = getTenantId(req);
    const sections = await Section.countDocuments({ classId: id, schoolId });
    if (sections > 0) {
      throw AppError.badRequest("Cannot delete class with sections");
    }
    const students = await Student.countDocuments({ classId: id, schoolId, status: "active" });
    if (students > 0) {
      throw AppError.badRequest("Cannot delete class with active students enrolled");
    }
    const timetable = await Timetable.countDocuments({ classId: id, schoolId });
    if (timetable > 0) {
      throw AppError.badRequest("Cannot delete class with timetable entries");
    }
    const cls = await Class.findOneAndDelete({ _id: id, schoolId });
    if (!cls) {
      throw AppError.notFound("Class not found");
    }
    await createAuditLog({
      schoolId,
      userId: req.user!.userId,
      action: "DELETE",
      entity: "Class",
      entityId: id
    });
    res.json({ message: "Class deleted" });
  } catch (error) {
    next(error);
  }
}

export async function getSections(req: Request, res: Response, next: NextFunction) {
  try {
    const schoolId = getTenantId(req);
    const { classId } = req.query;
    const dbQuery: any = { schoolId };
    if (classId !== undefined && classId !== "") dbQuery.classId = ObjectIdSchema.parse(classId);
    const sections = await Section.find(dbQuery).populate("classId").lean();
    res.json({ data: sections });
  } catch (error) {
    next(error);
  }
}

export async function createSection(req: Request, res: Response, next: NextFunction) {
  const session = await mongoose.startSession();
  try {
    const data = withTenant(req, CreateSectionSchema.parse(req.body) as any);
    let section: any;
    await session.withTransaction(async () => {
      const existingClass = await Class.findOne({ _id: data.classId, schoolId: data.schoolId }).session(session);
      if (!existingClass) {
        throw AppError.notFound("Class not found");
      }
      const existing = await Section.findOne({ schoolId: data.schoolId, classId: data.classId, name: data.name }).session(session);
      if (existing) {
        throw AppError.conflict("Section name already exists for this class");
      }
      [section] = await Section.create([data], { session });
      await Class.findOneAndUpdate({ _id: data.classId, schoolId: data.schoolId }, { $push: { sectionIds: section._id } }, { session });
      await createAuditLog({
        schoolId: data.schoolId,
        session,
        userId: req.user!.userId,
        action: "CREATE",
        entity: "Section",
        entityId: section._id.toString(),
        after: { name: section.name, classId: section.classId.toString() }
      });
    });
    res.status(201).json({ section });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
}

export async function updateSection(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.validatedParams as any;
    const rawData = req.validatedBody as any;
    const { schoolId: _ignored, ...data } = rawData;
    const schoolId = getTenantId(req);
    const section = await Section.findOneAndUpdate({ _id: id, schoolId }, data, { new: true });
    if (!section) {
      throw AppError.notFound("Section not found");
    }
    await createAuditLog({
      schoolId,
      userId: req.user!.userId,
      action: "UPDATE",
      entity: "Section",
      entityId: section._id.toString(),
      after: data
    });
    res.json({ section });
  } catch (error) {
    next(error);
  }
}

export async function deleteSection(req: Request, res: Response, next: NextFunction) {
  const session = await mongoose.startSession();
  try {
    const { id } = req.validatedParams as any;
    const schoolId = getTenantId(req);
    await session.withTransaction(async () => {
      const section = await Section.findOne({ _id: id, schoolId }).session(session);
      if (!section) {
        throw AppError.notFound("Section not found");
      }
      const students = await Student.countDocuments({ sectionId: id, schoolId, status: "active" }).session(session);
      if (students > 0) {
        throw AppError.badRequest("Cannot delete section with active students enrolled");
      }
      const timetable = await Timetable.countDocuments({ sectionId: id, schoolId }).session(session);
      if (timetable > 0) {
        throw AppError.badRequest("Cannot delete section with timetable entries");
      }
      await Section.findOneAndDelete({ _id: id, schoolId }).session(session);
      await Class.findOneAndUpdate({ _id: section.classId, schoolId }, { $pull: { sectionIds: id } }, { session });
      await createAuditLog({
        schoolId,
        session,
        userId: req.user!.userId,
        action: "DELETE",
        entity: "Section",
        entityId: id
      });
    });
    res.json({ message: "Section deleted" });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
}

export async function getSubjects(req: Request, res: Response, next: NextFunction) {
  try {
    const schoolId = getTenantId(req);
    const { classId } = req.query;
    const dbQuery: any = { schoolId };
    if (classId !== undefined && classId !== "") dbQuery.classIds = ObjectIdSchema.parse(classId);
    const subjects = await Subject.find(dbQuery).populate("classIds teacherId").lean();
    res.json({ data: subjects });
  } catch (error) {
    next(error);
  }
}

export async function createSubject(req: Request, res: Response, next: NextFunction) {
  try {
    const data = withTenant(req, CreateSubjectSchema.parse(req.body) as any);
    const existing = await Subject.findOne({ schoolId: data.schoolId, code: data.code });
    if (existing) {
      throw AppError.conflict("Subject code already exists");
    }
    const subject = await Subject.create(data);
    await createAuditLog({
      schoolId: data.schoolId,
      userId: req.user!.userId,
      action: "CREATE",
      entity: "Subject",
      entityId: subject._id.toString(),
      after: { name: subject.name, code: subject.code }
    });
    res.status(201).json({ subject });
  } catch (error) {
    next(error);
  }
}

export async function updateSubject(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.validatedParams as any;
    const rawData = req.validatedBody as any;
    const { schoolId: _ignored, ...data } = rawData;
    const schoolId = getTenantId(req);
    const subject = await Subject.findOneAndUpdate({ _id: id, schoolId }, data, { new: true });
    if (!subject) {
      throw AppError.notFound("Subject not found");
    }
    await createAuditLog({
      schoolId,
      userId: req.user!.userId,
      action: "UPDATE",
      entity: "Subject",
      entityId: subject._id.toString(),
      after: data
    });
    res.json({ subject });
  } catch (error) {
    next(error);
  }
}

export async function deleteSubject(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.validatedParams as any;
    const schoolId = getTenantId(req);
    const exams = await Exam.countDocuments({ subjects: { $elemMatch: { subjectId: id } }, schoolId });
    if (exams > 0) {
      throw AppError.badRequest("Cannot delete subject referenced by exams");
    }
    const homework = await Homework.countDocuments({ subjectId: id, schoolId });
    if (homework > 0) {
      throw AppError.badRequest("Cannot delete subject referenced by homework");
    }
    const timetable = await Timetable.countDocuments({ subjectId: id, schoolId });
    if (timetable > 0) {
      throw AppError.badRequest("Cannot delete subject referenced by timetable entries");
    }
    const subject = await Subject.findOneAndDelete({ _id: id, schoolId });
    if (!subject) {
      throw AppError.notFound("Subject not found");
    }
    await createAuditLog({
      schoolId,
      userId: req.user!.userId,
      action: "DELETE",
      entity: "Subject",
      entityId: id
    });
    res.json({ message: "Subject deleted" });
  } catch (error) {
    next(error);
  }
}