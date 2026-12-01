import { describe, expect, it } from "vitest";
import { PaymentQuerySchema } from "./index.js";

describe("payment list pagination", () => {
  it("uses the first page when a receipt lookup supplies only a limit", () => {
    expect(PaymentQuerySchema.parse({ limit: "1" })).toMatchObject({ page: 1, limit: 1 });
  });

  it("rejects a page below one", () => {
    expect(PaymentQuerySchema.safeParse({ page: "0" }).success).toBe(false);
  });
});
