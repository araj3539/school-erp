import { Types } from "mongoose";
import { UserRole } from "@school-erp/shared";
import { PTMSession, Student, Teacher, Class } from "../models/index.js";import {AppError} from "../utils/errors.js";import {createAuditLog} from "./auditLog.js";import {enqueueNotificationEvent} from "./notificationService.js";
const oid=(id:string)=>new Types.ObjectId(id);const day=(d:Date)=>{const x=new Date(d);x.setHours(0,0,0,0);return x};
async function validateScope(schoolId:string,data:any){const [tc,cc]=await Promise.all([Teacher.countDocuments({_id:{$in:data.teacherIds},schoolId,status:"active"}),Class.countDocuments({_id:{$in:data.classIds},schoolId})]);if(tc!==data.teacherIds.length)throw AppError.badRequest("All PTM teachers must be active teachers in this school");if(cc!==data.classIds.length)throw AppError.badRequest("All PTM classes must belong to this school");}
export async function createPTM(schoolId:string,data:any,actorId:string){await validateScope(schoolId,data);const s=await PTMSession.create({...data,schoolId,date:day(data.date),createdBy:actorId});await createAuditLog({schoolId,userId:actorId,action:"CREATE",entity:"PTMSession",entityId:s.id,after:{title:s.title,date:s.date,status:s.status}});return s.toObject();}
export async function listPTMs(schoolId:string,q:any){const f:any={schoolId};if(q.date){const d=day(new Date(q.date));f.date={$gte:d,$lt:new Date(d.getTime()+86400000)}}if(q.status)f.status=q.status;return PTMSession.find(f).sort({date:1,startAt:1}).populate("classIds","name").populate("teacherIds","firstName lastName employeeId").lean();}
export async function getPTM(schoolId:string,id:string){const s=await PTMSession.findOne({_id:id,schoolId}).populate("classIds","name").populate("teacherIds","firstName lastName employeeId").lean();if(!s)throw AppError.notFound("PTM not found");return s;}
const end=(d:Date,m:number)=>new Date(d.getTime()+m*60000);
export async function openPTM(schoolId:string,id:string,actorId:string){const s=await PTMSession.findOneAndUpdate({_id:id,schoolId,status:"draft"},{status:"open"},{new:true});if(!s)throw AppError.badRequest("PTM is not in draft state");await createAuditLog({schoolId,userId:actorId,action:"OPEN",entity:"PTMSession",entityId:id,after:{status:"open"}});return s.toObject();}
export async function bookPTM(schoolId:string,id:string,data:any,actorId:string){const s=await PTMSession.findOne({_id:id,schoolId,status:"open"});if(!s)throw AppError.badRequest("PTM is not open for booking");const st=await Student.findOne({_id:data.studentId,schoolId,status:"active"}).select("_id parentIds classId").lean();if(!st)throw AppError.notFound("Student not found");if(!st.parentIds.some(p=>p.toString()===actorId))throw AppError.forbidden("Parent does not have access to this student");if(!s.teacherIds.some(t=>t.toString()===data.teacherId))throw AppError.badRequest("Teacher is not participating in this PTM");if(!st.classId||!s.classIds.some(c=>c.toString()===st.classId!.toString()))throw AppError.badRequest("Student class is not participating in this PTM");const start=new Date(data.startAt),finish=end(start,s.slotMinutes);if(start<s.startAt||finish>s.endAt)throw AppError.badRequest("Appointment is outside PTM hours");const conflict=s.appointments.some(a=>a.status!=="cancelled"&&a.startAt<finish&&a.endAt>start&&(a.teacherId.toString()===data.teacherId||a.parentId.toString()===actorId));if(conflict)throw AppError.conflict("Teacher or parent already has an appointment in this time slot");s.appointments.push({parentId:oid(actorId),studentId:oid(data.studentId),teacherId:oid(data.teacherId),startAt:start,endAt:finish,status:"booked",actionItems:[],createdAt:new Date()} as any);await s.save();const a:any=s.appointments[s.appointments.length-1];await createAuditLog({schoolId,userId:actorId,action:"BOOK",entity:"PTMAppointment",entityId:a._id.toString(),after:{sessionId:id,studentId:data.studentId,teacherId:data.teacherId,startAt:start}});const t=await Teacher.findOne({_id:data.teacherId,schoolId}).select("userId").lean();if(t?.userId)await enqueueNotificationEvent({schoolId:oid(schoolId),eventType:"ptm.booked",category:"announcement",priority:"normal",recipientIds:[t.userId],title:"PTM appointment booked",message:`A parent booked an appointment at ${start.toISOString()}.`,idempotencyKey:`ptm:${id}:${a._id}`});return s.toObject();}
const MANAGEMENT_ROLES = new Set<UserRole>([UserRole.SUPER_ADMIN, UserRole.PRINCIPAL]);
export async function updateAppointment(schoolId: string, id: string, appointmentId: string, data: any, actorId: string, actorRole: UserRole = UserRole.PARENT) {
  const s = await PTMSession.findOne({ _id: id, schoolId });
  if (!s) throw AppError.notFound("PTM not found");
  const a: any = (s.appointments as any).id(appointmentId);
  if (!a) throw AppError.notFound("Appointment not found");
  const isManagement = MANAGEMENT_ROLES.has(actorRole);
  if (!isManagement) {
    if (a.parentId.toString() !== actorId) throw AppError.forbidden("You are not authorized to modify this appointment");
    if ((data.status && data.status !== "cancelled") || data.notes !== undefined || data.actionItems !== undefined) {
      throw AppError.forbidden("Parents may only cancel their appointment");
    }
  }
  if (data.status) a.status = data.status;
  if (data.notes !== undefined) a.notes = data.notes;
  if (data.actionItems !== undefined) a.actionItems = data.actionItems;
  await s.save();
  await createAuditLog({ schoolId, userId: actorId, action: "UPDATE", entity: "PTMAppointment", entityId: appointmentId, after: { status: a.status, notes: a.notes } });
  return s.toObject();
}