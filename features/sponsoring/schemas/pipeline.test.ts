import { describe, expect, it } from "vitest";
import { nextSponsorStatus, pipelineMoveSchema } from "./pipeline";

const id = "3f2b8c1e-5d44-4a8e-9f0a-1b2c3d4e5f60";

describe("pipelineMoveSchema", () => {
  it("accepts a move between ordinary statuses without an amount", () => {
    expect(pipelineMoveSchema.safeParse({ id, status: "contacted" }).success).toBe(true);
  });

  it("requires a pledged amount when moving to pledged or paid", () => {
    expect(pipelineMoveSchema.safeParse({ id, status: "pledged" }).success).toBe(false);
    expect(pipelineMoveSchema.safeParse({ id, status: "paid" }).success).toBe(false);
    expect(pipelineMoveSchema.safeParse({ id, status: "pledged", pledgedMinor: 30000 }).success).toBe(true);
    expect(pipelineMoveSchema.safeParse({ id, status: "paid", pledgedMinor: 30000 }).success).toBe(true);
  });

  it("rejects malformed ids, invalid amounts, and unknown fields", () => {
    expect(pipelineMoveSchema.safeParse({ id: "bad", status: "idea" }).success).toBe(false);
    expect(pipelineMoveSchema.safeParse({ id, status: "pledged", pledgedMinor: -1 }).success).toBe(false);
    expect(pipelineMoveSchema.safeParse({ id, status: "idea", extra: true }).success).toBe(false);
  });
});

describe("nextSponsorStatus", () => {
  it("walks the usual order and stops at paid and declined", () => {
    expect((["idea", "contacted", "replied", "negotiating", "pledged"] as const).map(nextSponsorStatus))
      .toEqual(["contacted", "replied", "negotiating", "pledged", "paid"]);
    expect(nextSponsorStatus("paid")).toBeNull();
    expect(nextSponsorStatus("declined")).toBeNull();
  });
});
