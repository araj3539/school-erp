import { Router } from "express";
import { authenticate, requireAnyPermission, requirePermission, validate } from "../middleware/index.js";
import { CreateStudentBehaviourSchema, StudentBehaviourQuerySchema, UpdateStudentBehaviourSchema } from "../validators/studentBehaviour.js";
import { IdParamSchema } from "../validators/index.js";
import { create, list, detail, update, acknowledge } from "../controllers/studentBehaviourController.js";

const r = Router();
r.use(authenticate);
r.get("/", requireAnyPermission("students:read", "students:read:own", "students:read:child"), validate(StudentBehaviourQuerySchema, "query"), list);
r.get("/:id", requireAnyPermission("students:read", "students:read:own", "students:read:child"), validate(IdParamSchema, "params"), detail);
r.post("/", requirePermission("students:read"), validate(CreateStudentBehaviourSchema, "body"), create);
r.patch("/:id", requirePermission("students:read"), validate(IdParamSchema, "params"), validate(UpdateStudentBehaviourSchema, "body"), update);
r.post("/:id/acknowledge", requirePermission("students:read:child"), validate(IdParamSchema, "params"), acknowledge);

export default r;
