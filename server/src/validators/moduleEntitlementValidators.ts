import { z } from "zod";
import { ObjectIdSchema } from "@school-erp/shared";

export const ModuleIdSchema = z.object({
  schoolId: ObjectIdSchema,
  moduleId: z.string().trim().min(1).max(64).regex(/^[a-zA-Z][a-zA-Z0-9]*$/),
});

export const ModuleEntitlementUpdateSchema = z.object({
  enabled: z.boolean(),
});
