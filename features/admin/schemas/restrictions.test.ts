import { describe, expect, it } from "vitest";
import { restrictSchema, untilFor } from "./restrictions";

describe("restriction input", () => {
  it("needs a reason, and a duration only for a lock", () => {
    expect(restrictSchema.safeParse({ kind: "locked", clerkUserId: "u", reason: "x", duration: "week" }).success).toBe(true);
    expect(restrictSchema.safeParse({ kind: "banned", clerkUserId: "u", reason: "x" }).success).toBe(true);
    expect(restrictSchema.safeParse({ kind: "banned", clerkUserId: "u", reason: "x", duration: "day" }).success).toBe(false);
    expect(restrictSchema.safeParse({ kind: "locked", clerkUserId: "u", reason: "x" }).success).toBe(false);
    expect(restrictSchema.safeParse({ kind: "locked", clerkUserId: "u", reason: "  ", duration: "day" }).success).toBe(false);
  });

  it("turns a duration into an end time", () => {
    const now = new Date("2026-11-26T12:00:00Z");
    expect(untilFor("week", now)).toBe("2026-12-03T12:00:00.000Z");
    expect(untilFor("open", now)).toBeNull();
  });
});
