import { Request, Response, NextFunction } from "express";
import { UserRole } from "@school-erp/shared";
import { getTenantId } from "../utils/tenant.js";
import { createBehaviour, listBehaviour, getBehaviour, updateBehaviour, acknowledgeBehaviour } from "../services/studentBehaviourService.js";
import { Student, Teacher } from "../models/index.js";
async function assertTeacherStudentAccess(req:Request,studentId:string){if(req.user!.role!==UserRole.TEACHER)return;const s=await Student.findOne({_id:studentId,schoolId:getTenantId(req)}).select("classId").lean();if(!s)return resForbidden();const t=await Teacher.findOne({userId:req.user!.userId,schoolId:getTenantId(req)}).select("classTeacherOf").lean();if(!t?.classTeacherOf?.some((id:any)=>id.toString()===s.classId?.toString()))return resForbidden();}
function resForbidden():never{throw Object.assign(new Error("You are not assigned to this student's class"),{statusCode:403});}
export async function create(req:Request,res:Response,next:NextFunction){try{const body=req.validatedBody!;if(req.user!.role===UserRole.PARENT||req.user!.role===UserRole.STUDENT)return res.status(403).json({error:"Not authorized"});await assertTeacherStudentAccess(req,body.studentId);res.status(201).json(await createBehaviour(getTenantId(req),body,req.user!.userId));}catch(e){next(e);}}
export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const q: any = { ...(req.validatedQuery || {}) };
    const schoolId = getTenantId(req);
    if (req.user!.role === UserRole.PARENT) {
      const students = await Student.find({ schoolId, parentIds: req.user!.userId }).select("_id").lean();
      if (!students.length) { res.json([]); return; }
      const allowedIds = students.map((s) => s._id);
      if (q.studentId && !allowedIds.some((id) => id.toString() === String(q.studentId))) {
        return res.status(403).json({ error: "Not authorized" });
      }
      if (!q.studentId) q.studentIds = allowedIds;
      res.json(await listBehaviour(schoolId, q));
      return;
    }
    if (req.user!.role === UserRole.STUDENT) {
      const s = await Student.findOne({ schoolId, userId: req.user!.userId }).select("_id").lean();
      if (!s) { res.json([]); return; }
      if (q.studentId && s._id.toString() !== String(q.studentId)) {
        return res.status(403).json({ error: "Not authorized" });
      }
      q.studentId = s._id.toString();
      res.json(await listBehaviour(schoolId, q));
      return;
    }
    if (req.user!.role === UserRole.TEACHER) {
      if (q.studentId) {
        await assertTeacherStudentAccess(req, q.studentId);
      } else {
        const teacher = await Teacher.findOne({ userId: req.user!.userId, schoolId }).select("classTeacherOf").lean();
        const classIds = teacher?.classTeacherOf ?? [];
        if (!classIds.length) { res.json([]); return; }
        const students = await Student.find({ schoolId, classId: { $in: classIds } }).select("_id").lean();
        if (!students.length) { res.json([]); return; }
        q.studentIds = students.map((s) => s._id);
      }
    }
    res.json(await listBehaviour(schoolId, q));
  } catch (e) { next(e); }
}
export async function detail(req:Request,res:Response,next:NextFunction){try{const doc:any=await getBehaviour(getTenantId(req),req.params.id);if(req.user!.role===UserRole.PARENT||req.user!.role===UserRole.STUDENT){const students=await Student.find({schoolId:getTenantId(req),...(req.user!.role===UserRole.PARENT?{parentIds:req.user!.userId}:{userId:req.user!.userId})}).select("_id").lean();if(!students.some((s:any)=>s._id.toString()===doc.studentId.toString()))return res.status(403).json({error:"Not authorized"});}if(req.user!.role===UserRole.TEACHER)await assertTeacherStudentAccess(req,doc.studentId.toString());res.json(doc);}catch(e){next(e);}}
export async function update(req:Request,res:Response,next:NextFunction){try{const body=req.validatedBody!;const doc:any=await getBehaviour(getTenantId(req),req.params.id);await assertTeacherStudentAccess(req,doc.studentId.toString());if(req.user!.role===UserRole.PARENT||req.user!.role===UserRole.STUDENT)return res.status(403).json({error:"Not authorized"});res.json(await updateBehaviour(getTenantId(req),req.params.id,body,req.user!.userId));}catch(e){next(e);}}
export async function acknowledge(req:Request,res:Response,next:NextFunction){try{if(req.user!.role!==UserRole.PARENT)return res.status(403).json({error:"Only a parent can acknowledge this record"});res.json(await acknowledgeBehaviour(getTenantId(req),req.params.id,req.user!.userId));}catch(e){next(e);}}
