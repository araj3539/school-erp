import { Router } from "express";
import { z } from "zod";
import { ObjectIdSchema } from "@school-erp/shared";
import { requireAnyPermission, requirePermission, validate } from "../middleware/index.js";
import { CreatePTMSchema, PTMQuerySchema, BookPTMSchema, PTMAppointmentUpdateSchema } from "../validators/ptm.js";
import { IdParamSchema } from "../validators/index.js";
import { create, list, detail, open, book, appointment } from "../controllers/ptmController.js";
import { cancel } from "../controllers/ptmCancelController.js";

const PTMAppointmentParamSchema = z.object({ id: ObjectIdSchema, appointmentId: ObjectIdSchema });
const r = Router();

r.get("/", requireAnyPermission("school:read", "students:read:child"), validate(PTMQuerySchema, "query"), list);
r.get("/:id", requireAnyPermission("school:read", "students:read:child"), validate(IdParamSchema, "params"), detail);
r.post("/", requirePermission("school:write"), validate(CreatePTMSchema, "body"), create);
r.post("/:id/open", requirePermission("school:write"), validate(IdParamSchema, "params"), open);
r.post("/:id/book", requirePermission("students:read:child"), validate(IdParamSchema, "params"), validate(BookPTMSchema, "body"), book);
r.post("/:id/appointments/:appointmentId/cancel", requireAnyPermission("school:write", "students:read:child"), validate(PTMAppointmentParamSchema, "params"), cancel);
r.patch("/:id/appointments/:appointmentId", requirePermission("school:write"), validate(PTMAppointmentParamSchema, "params"), validate(PTMAppointmentUpdateSchema, "body"), appointment);

export default r;