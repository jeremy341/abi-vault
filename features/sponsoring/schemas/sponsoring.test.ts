import { describe, expect, it } from "vitest";
import { activitySchema, companySchema } from "./sponsoring";

const base = {
  name: "Bäckerei Müller", branch: "", contactName: "", contactEmail: "", contactPhone: "", website: "",
  status: "idea" as const, ownerId: null, askedMinor: null, pledgedMinor: null, nextStep: "", nextStepOn: "", notes: "",
};

describe("companySchema", () => {
  it("accepts a bare idea", () => {
    expect(companySchema.safeParse(base).success).toBe(true);
  });

  it("needs a name", () => {
    expect(companySchema.safeParse({ ...base, name: "   " }).success).toBe(false);
  });

  it("needs an amount for a pledge or a payment", () => {
    expect(companySchema.safeParse({ ...base, status: "pledged" }).success).toBe(false);
    expect(companySchema.safeParse({ ...base, status: "paid" }).success).toBe(false);
    expect(companySchema.safeParse({ ...base, status: "pledged", pledgedMinor: 30000 }).success).toBe(true);
  });

  it("rejects a negative amount and a bad e-mail", () => {
    expect(companySchema.safeParse({ ...base, askedMinor: -1 }).success).toBe(false);
    expect(companySchema.safeParse({ ...base, contactEmail: "kein-mail" }).success).toBe(false);
    expect(companySchema.safeParse({ ...base, contactEmail: "a@b.de" }).success).toBe(true);
  });

  it("rejects fields it does not know", () => {
    expect(companySchema.safeParse({ ...base, archivedAt: "2026-01-01" }).success).toBe(false);
  });
});

describe("activitySchema", () => {
  const entry = { companyId: "3f2b8c1e-5d44-4a8e-9f0a-1b2c3d4e5f60", kind: "call" as const, occurredOn: "2026-11-26", summary: "Gespräch", newStatus: null, nextStep: null, nextStepOn: null };

  it("accepts a contact", () => {
    expect(activitySchema.safeParse(entry).success).toBe(true);
  });

  it("cannot set a pledge from here", () => {
    expect(activitySchema.safeParse({ ...entry, newStatus: "pledged" }).success).toBe(false);
  });

  it("needs a summary and a real date format", () => {
    expect(activitySchema.safeParse({ ...entry, summary: " " }).success).toBe(false);
    expect(activitySchema.safeParse({ ...entry, occurredOn: "26.11.2026" }).success).toBe(false);
  });
});
