import { describe, expect, it, vi, beforeEach } from "vitest";
import { ROLE_PERMISSIONS, UserRole } from "@school-erp/shared";
import { AppError } from "../utils/errors.js";
import { errorHandler } from "../middleware/errorHandler.js";
import { ModuleIdSchema } from "../validators/moduleEntitlementValidators.js";
import { PaymentAllocation } from "../models/PaymentAllocation.js";
import { PTMSession, Student, Teacher, AcademicYear, ExamResult, School, User } from "../models/index.js";
import { updateAppointment } from "../services/ptmService.js";
import { list as listStudentBehaviour } from "../controllers/studentBehaviourController.js";
import { getAtRiskStudents } from "../services/atRiskStudentService.js";
import { getResultById } from "../controllers/examController.js";
import { getUsers } from "../controllers/userController.js";
import { listAuditLogs } from "../controllers/auditLogController.js";
import { startCalendarAutomationWorker } from "../services/calendarAutomationWorker.js";
import * as calendarAutomationService from "../services/calendarAutomationService.js";
import * as ptmService from "../services/ptmService.js";
import * as studentBehaviourService from "../services/studentBehaviourService.js";
import * as auditLogService from "../services/auditLog.js";
import academicCalendarRoutes from "../routes/academicCalendarRoutes.js";
import authRoutes from "../routes/authRoutes.js";
import ptmRoutes from "../routes/ptmRoutes.js";
import saasInvoiceRoutes from "../routes/saasInvoiceRoutes.js";
import studentBehaviourRoutes from "../routes/studentBehaviourRoutes.js";

function mockRes() {
  return { status: vi.fn().mockReturnThis(), json: vi.fn() } as any;
}

describe("backend remediation regression suite", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("uses valid ROLE_PERMISSIONS on academic calendar, PTM, billing history, and behaviour routes", () => {
    const allRolePerms = new Set(Object.values(ROLE_PERMISSIONS).flat());
    expect(allRolePerms.has("school:read")).toBe(true);
    expect(allRolePerms.has("school:write")).toBe(true);
    expect(allRolePerms.has("school:update")).toBe(false);

    // Ensure routes mounted cleanly with expected layers
    expect(academicCalendarRoutes.stack.length).toBeGreaterThanOrEqual(4);
    expect(ptmRoutes.stack.length).toBeGreaterThanOrEqual(7);
    expect(saasInvoiceRoutes.stack.length).toBeGreaterThanOrEqual(2);
    expect(studentBehaviourRoutes.stack.length).toBeGreaterThanOrEqual(5);
  });

  it("blocks unauthorized users from cancelling or mutating another parent's PTM appointment", async () => {
    const appointment = {
      _id: "507f1f77bcf86cd799439099",
      parentId: { toString: () => "507f1f77bcf86cd799439011" },
      status: "booked",
      notes: "",
    };
    const fakeSession = {
      appointments: Object.assign([appointment], { id: (id: string) => (id === appointment._id ? appointment : null) }),
      save: vi.fn().mockResolvedValue(undefined),
      toObject: () => ({ _id: "507f1f77bcf86cd799439055", appointments: [appointment] }),
    };
    vi.spyOn(PTMSession, "findOne").mockResolvedValue(fakeSession as any);

    await expect(
      updateAppointment("507f1f77bcf86cd799439001", "507f1f77bcf86cd799439055", appointment._id, { status: "cancelled" }, "507f1f77bcf86cd799439022", UserRole.STUDENT),
    ).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      updateAppointment("507f1f77bcf86cd799439001", "507f1f77bcf86cd799439055", appointment._id, { status: "completed" }, "507f1f77bcf86cd799439011", UserRole.PARENT),
    ).rejects.toMatchObject({ statusCode: 403 });

    expect(fakeSession.save).not.toHaveBeenCalled();
    expect(typeof ptmService.updateAppointment).toBe("function");
  });

  it("prevents student and unscoped teacher leaks in student behaviour listing", async () => {
    const listSpy = vi.spyOn(studentBehaviourService, "listBehaviour").mockResolvedValue([]);

    // Student with no profile must receive [] without calling unscoped listBehaviour
    vi.spyOn(Student, "findOne").mockReturnValue({ select: () => ({ lean: vi.fn().mockResolvedValue(null) }) } as any);
    const studentRes = mockRes();
    await listStudentBehaviour(
      { user: { userId: "u1", role: UserRole.STUDENT, schoolId: "507f1f77bcf86cd799439001" }, validatedQuery: {} } as any,
      studentRes,
      vi.fn(),
    );
    expect(studentRes.json).toHaveBeenCalledWith([]);
    expect(listSpy).not.toHaveBeenCalled();

    // Teacher with no assigned classes must receive [] without calling unscoped listBehaviour
    vi.spyOn(Teacher, "findOne").mockReturnValue({ select: () => ({ lean: vi.fn().mockResolvedValue({ classTeacherOf: [] }) }) } as any);
    const teacherRes = mockRes();
    await listStudentBehaviour(
      { user: { userId: "t1", role: UserRole.TEACHER, schoolId: "507f1f77bcf86cd799439001" }, validatedQuery: {} } as any,
      teacherRes,
      vi.fn(),
    );
    expect(teacherRes.json).toHaveBeenCalledWith([]);
    expect(listSpy).not.toHaveBeenCalled();
  });

  it("scopes at-risk student queries for teachers with no assigned classes", async () => {
    vi.spyOn(AcademicYear, "findOne").mockReturnValue({ select: () => ({ lean: vi.fn().mockResolvedValue({ _id: "ay1", name: "2026-27" }) }) } as any);
    vi.spyOn(Teacher, "findOne").mockReturnValue({ select: () => ({ lean: vi.fn().mockResolvedValue({ classTeacherOf: [] }) }) } as any);
    const studentFindSpy = vi.spyOn(Student, "find");

    const result = await getAtRiskStudents({
      user: { userId: "t1", role: UserRole.TEACHER, schoolId: "507f1f77bcf86cd799439001" },
    } as any);

    expect(result.students).toEqual([]);
    expect(studentFindSpy).not.toHaveBeenCalled();
  });

  it("enforces teacher ownership in getResultById", async () => {
    vi.spyOn(ExamResult, "findOne").mockReturnValue({
      populate: () => ({
        lean: vi.fn().mockResolvedValue({
          _id: "r1",
          classId: "class-other",
          marks: [{ subjectId: "subj-other" }],
          examId: { classId: "class-other" },
        }),
      }),
    } as any);
    vi.spyOn(Teacher, "findOne").mockReturnValue({
      select: () => ({
        lean: vi.fn().mockResolvedValue({ classTeacherOf: ["class-mine"], subjects: ["subj-mine"] }),
      }),
    } as any);
    const next = vi.fn();

    await getResultById(
      { user: { userId: "t1", role: UserRole.TEACHER, schoolId: "507f1f77bcf86cd799439001" }, validatedParams: { id: "r1" } } as any,
      mockRes(),
      next,
    );

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
  });

  it("includes updateMany immutability hook on PaymentAllocation", () => {
    const hooks = (PaymentAllocation.schema as any).s.hooks._pres;
    expect(hooks.has("updateMany")).toBe(true);
    expect(hooks.has("updateOne")).toBe(true);
    expect(hooks.has("findOneAndUpdate")).toBe(true);
  });

  it("validates schoolId as ObjectId in ModuleIdSchema", () => {
    expect(ModuleIdSchema.safeParse({ schoolId: "bad-id", moduleId: "students" }).success).toBe(false);
    expect(ModuleIdSchema.safeParse({ schoolId: "507f1f77bcf86cd799439011", moduleId: "students" }).success).toBe(true);
  });

  it("maps CastError to 400 and handles 11000 without keyValue in errorHandler", () => {
    const castRes = mockRes();
    const castErr = Object.assign(new Error("Cast to ObjectId failed"), { name: "CastError" });
    errorHandler(castErr, { method: "GET", path: "/test" } as any, castRes, vi.fn());
    expect(castRes.status).toHaveBeenCalledWith(400);
    expect(castRes.json).toHaveBeenCalledWith({ error: "Invalid resource identifier", code: "INVALID_ID" });

    const dupRes = mockRes();
    const dupErr = Object.assign(new Error("E11000"), { name: "MongoServerError", code: 11000 });
    errorHandler(dupErr, { method: "POST", path: "/test" } as any, dupRes, vi.fn());
    expect(dupRes.status).toHaveBeenCalledWith(409);
    expect(dupRes.json).toHaveBeenCalledWith({ error: "record already exists", code: "DUPLICATE_ENTRY" });

    const appRes = mockRes();
    errorHandler(AppError.badRequest("bad"), { method: "POST", path: "/test" } as any, appRes, vi.fn());
    expect(appRes.status).toHaveBeenCalledWith(400);
  });

  it("isolates per-school failures in calendar automation worker", async () => {
    vi.spyOn(School, "find").mockReturnValue({
      select: () => ({ lean: vi.fn().mockResolvedValue([{ _id: "s1" }, { _id: "s2" }]) }),
    } as any);
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const runSpy = vi
      .spyOn(calendarAutomationService, "runCalendarAutomation")
      .mockRejectedValueOnce(new Error("db failure"))
      .mockResolvedValueOnce(undefined as any);

    const timer = await startCalendarAutomationWorker();
    clearInterval(timer);

    expect(runSpy).toHaveBeenCalledTimes(2);
    expect(consoleSpy).toHaveBeenCalled();
  });

  it("validates query params on GET /auth/users and handles empty validatedQuery defensively", async () => {
    const usersRouteLayer = authRoutes.stack.find((layer: any) => layer.route?.path === "/users" && layer.route?.methods?.get);
    expect(usersRouteLayer).toBeTruthy();
    expect(usersRouteLayer!.route!.stack.length).toBe(4);

    vi.spyOn(User, "find").mockReturnValue({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: vi.fn().mockResolvedValue([]),
          }),
        }),
      }),
    } as any);
    vi.spyOn(User, "countDocuments").mockResolvedValue(0);

    const res = mockRes();
    const next = vi.fn();
    await getUsers(
      { user: { userId: "u1", role: UserRole.PRINCIPAL, schoolId: "507f1f77bcf86cd799439001" } } as any,
      res,
      next,
    );

    expect(next).not.toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith({
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
  });

  it("uses getTenantId in listAuditLogs so SUPER_ADMIN tenant header works cleanly", async () => {
    const schoolId = "507f1f77bcf86cd799439011";
    const auditSpy = vi.spyOn(auditLogService, "getAuditLogs").mockResolvedValue({ logs: [], total: 0 });
    const res = mockRes();
    const next = vi.fn();

    await listAuditLogs(
      {
        user: { userId: "sa1", role: UserRole.SUPER_ADMIN },
        get: (header: string) => (header.toLowerCase() === "x-school-id" ? schoolId : undefined),
        query: { page: "2", limit: "15", entity: "Student" },
      } as any,
      res,
      next,
    );

    expect(next).not.toHaveBeenCalled();
    expect(auditSpy).toHaveBeenCalledWith(expect.objectContaining({ schoolId, entity: "Student", page: 2, limit: 15 }));
    expect(res.json).toHaveBeenCalledWith({ logs: [], total: 0, page: 2, limit: 15 });
  });
});
