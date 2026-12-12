import { Request, Response, NextFunction } from "express";
import { Teacher } from "../models/index.js";
import { CreateTeacherSchema } from "../validators/index.js";
import { createAuditLog } from "../services/auditLog.js";
import { AppError } from "../utils/errors.js";
import { getTenantId, withTenant } from "../utils/tenant.js";
import { escapeRegex } from "../utils/strings.js";
import { generateEmployeeId } from "@school-erp/shared";

export async function getTeachers(req: Request, res: Response, next: NextFunction) {
  try {
    const schoolId = getTenantId(req);
    const query = req.validatedQuery as any;
    const { page = 1, limit = 20, sortBy, sortOrder, ...filters } = query;
    const dbQuery: any = { schoolId };
    if (filters.status) dbQuery.status = filters.status;
    if (filters.search) {
      const search = escapeRegex(String(filters.search));
      dbQuery.$or = [
        { firstName: { $regex: search, $options: "i" } },
        { lastName: { $regex: search, $options: "i" } },
        { employeeId: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } }
      ];
    }
    const sort: any = {};
    if (sortBy) sort[sortBy] = sortOrder === "asc" ? 1 : -1;
    else sort.createdAt = -1;
    const skip = (page - 1) * limit;
    const [teachers, groups] = await Promise.all([
      Teacher.find(dbQuery).populate("subjects classTeacherOf").sort({ ...sort, _id: sort._id ?? 1 }).skip(skip).limit(limit).lean(),
      Teacher.aggregate([{ $match: Teacher.find(dbQuery).cast(Teacher) }, { $group: { _id: "$status", count: { $sum: 1 } } }])
    ]);
    const statusCounts = Object.fromEntries(groups.map(group => [group._id, group.count]));
    const total = groups.reduce((sum, group) => sum + group.count, 0);
    res.json({
      data: teachers, statusCounts,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
    });
  } catch (error) {
    next(error);
  }
}

export async function getTeacherById(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.validatedParams as any;
    const teacher = await Teacher.findOne({ _id: id, schoolId: getTenantId(req) }).populate("subjects classTeacherOf userId");
    if (!teacher) {
      throw AppError.notFound("Teacher not found");
    }
    res.json({ teacher });
  } catch (error) {
    next(error);
  }
}

export async function createTeacher(req: Request, res: Response, next: NextFunction) {
  try {
    const data = withTenant(req, CreateTeacherSchema.parse(req.body) as any);
    if (!data.employeeId) {
      data.employeeId = generateEmployeeId();
    }
    const existing = await Teacher.findOne({ schoolId: data.schoolId, employeeId: data.employeeId });
    if (existing) {
      throw AppError.conflict("Employee ID already exists");
    }
    const existingEmail = await Teacher.findOne({ schoolId: data.schoolId, email: data.email });
    if (existingEmail) {
      throw AppError.conflict("Email already registered");
    }
    const teacher = await Teacher.create(data);
    await createAuditLog({
      schoolId: data.schoolId,
      userId: req.user!.userId,
      action: "CREATE",
      entity: "Teacher",
      entityId: teacher._id.toString(),
      after: { employeeId: teacher.employeeId, name: `${teacher.firstName} ${teacher.lastName}` }
    });
    res.status(201).json({ teacher });
  } catch (error) {
    next(error);
  }
}

export async function updateTeacher(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.validatedParams as any;
    const rawData = req.validatedBody as any;
    const { schoolId: _ignored, ...data } = rawData;
    const schoolId = getTenantId(req);
    const teacher = await Teacher.findOneAndUpdate({ _id: id, schoolId }, data, { new: true });
    if (!teacher) {
      throw AppError.notFound("Teacher not found");
    }
    await createAuditLog({
      schoolId,
      userId: req.user!.userId,
      action: "UPDATE",
      entity: "Teacher",
      entityId: teacher._id.toString(),
      after: data
    });
    res.json({ teacher });
  } catch (error) {
    next(error);
  }
}

export async function deleteTeacher(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.validatedParams as any;
    const schoolId = getTenantId(req);
    const teacher = await Teacher.findOneAndUpdate({ _id: id, schoolId }, { status: "inactive" }, { new: true });
    if (!teacher) {
      throw AppError.notFound("Teacher not found");
    }
    await createAuditLog({
      schoolId,
      userId: req.user!.userId,
      action: "DELETE",
      entity: "Teacher",
      entityId: teacher._id.toString()
    });
    res.json({ message: "Teacher deactivated" });
  } catch (error) {
    next(error);
  }
}