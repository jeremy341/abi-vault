import { describe, expect, it } from "vitest";
import { auditReceiptsInputSchema, auditTransactionsInputSchema } from "./schemas";

describe("audit input schemas", () => {
  it("rejects a reversed transaction date range", () => {
    expect(auditTransactionsInputSchema.safeParse({ from: "2026-12-02", to: "2026-12-01" }).success).toBe(false);
  });

  it("defaults transaction paging and rejects unknown receipt states", () => {
    expect(auditTransactionsInputSchema.parse({}).limit).toBe(50);
    expect(auditReceiptsInputSchema.safeParse({ status: "archived" }).success).toBe(false);
  });
});
