import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { ObjectIdSchema } from "@school-erp/shared";
import { allocatePaymentManually } from "../services/manualPaymentAllocationService.js";
import { getTenantId } from "../utils/tenant.js";

const schema = z.object({
  allocations: z.array(z.object({ feeItemId: ObjectIdSchema, amount: z.number().positive() })).min(1).max(100),
});

export async function manualAllocatePayment(req: Request, res: Response, next: NextFunction) {
  try {
    const schoolId = getTenantId(req);
    const data = schema.parse(req.body);
    res.json({ allocation: await allocatePaymentManually(schoolId, req.params.id, data.allocations, req.user!.userId) });
  } catch (e) { next(e); }
}
